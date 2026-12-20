/**
 * motor/index.js
 *
 * crearMotor: el núcleo (bucle, teclado, mundo, escenas, dibujo y sistemas base)
 * más los plugins que el juego elija (ver motor/plugins/).
 */

import { raiz, effect, computed, onCleanup, signal, alFallar } from './senales.js'
import { crearBucle } from './bucle.js'
import { crearEntrada } from './entrada.js'
import { crearMundo } from './mundo.js'
import { crearDirector } from './escenas.js'
import { crearLienzo } from './lienzo.js'
import { crearRender } from './render.js'
import { crearTransiciones } from './transiciones.js'
import { crearNucleo, instalarPlugins } from './nucleo.js'
import { crearAlChocar, crearTemporizadores } from './sistemas.js'
import { hud } from './dom.js'
import { azar } from './util.js'

export * from './senales.js'
export * from './util.js'
export { crearBucle, crearEntrada, crearMundo, crearDirector, crearLienzo }
export { chocan, bordes, ladoDeChoque, contiene } from './mundo.js'
export { FASES } from './nucleo.js'
export { crearAvisos } from './avisos.js'
export { origenDe } from './errores.js'
export { persistente } from './almacen.js'
export { enlazar, hud } from './dom.js'

/**
 * crearMotor({ canvas (elemento o selector), ancho, alto, fondo, escenas, inicial, teclaPausa, transicion, plugins })
 * Cada escena es (motor, datos) => void; lo que cree dentro se destruye al salir de ella.
 * En pantallas sin juego (título, menús, fin) llama a m.sinPausa(): ahí la tecla de pausa no pausa.
 * `transicion`: segundos del fundido por defecto al cambiar con ir() (0 = instantáneo).
 * `plugins`: piezas opcionales, p. ej. [mapa(), plataformas(), camara()].
 * `dibujarPausa`: (lienzo) => … dibuja tu propia pantalla de pausa en lugar de la del motor.
 */
export function crearMotor({
  canvas,
  ancho = 800,
  alto = 600,
  fondo = '#000',
  escenas = {},
  inicial,
  teclaPausa = 'KeyP',
  dibujarPausa,
  transicion = 0,
  plugins = [],
}) {
  return raiz((liberar) => {
    const bucle = crearBucle()
    const entrada = crearEntrada(window)
    const mundo = crearMundo()
    const lienzo = crearLienzo(typeof canvas === 'string' ? document.querySelector(canvas) : canvas, { ancho, alto })
    const director = crearDirector(escenas, (capa) => contextoDe(capa))
    const { velo, conTransicion, enTransicion } = crearTransiciones(bucle)
    const ejeX = entrada.eje(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD'])
    const ejeY = entrada.eje(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS'])
    // Una escena superpuesta que congela detiene también los sistemas
    const congelado = computed(() => director.pila().slice(1).some((c) => c.congela))
    const { host, registros } = crearNucleo({ cadaPaso: bucle.cadaPaso, mundo, ancho, alto, congelado })
    // El primer error en una escena, regla o dibujo congela el juego y se muestra en el lienzo
    const fallo = signal(null)
    let velocidadAntes = 1
    onCleanup(
      alFallar((error) => {
        if (fallo.peek()) return
        console.error('[motor]', error)
        velocidadAntes = bucle.velocidad.peek()
        bucle.velocidad.set(0)
        fallo.set({ error, escena: director.actual.peek()?.nombre })
      }),
    )
    const { dibujar } = crearRender({ ...bucle, lienzo, mundo, fondo, velo, registros, fallo, dibujarPausa })
    // La tecla de pausa no actúa en escenas que la desactivan (título, menús…), salvo para reanudar
    if (teclaPausa) entrada.alPulsar(teclaPausa, () => (bucle.pausado.peek() || !director.pila.peek().at(-1)?.sinPausa) && bucle.alternarPausa())

    // Pestaña oculta → pausa (y se reanuda al volver)
    let pausaAutomatica = false
    const visibilidad = () => {
      if (document.hidden && !bucle.pausado.peek()) {
        pausaAutomatica = true
        bucle.pausado.set(true)
      } else if (!document.hidden && pausaAutomatica) {
        pausaAutomatica = false
        bucle.pausado.set(false)
      }
    }
    visibilidad()
    document.addEventListener('visibilitychange', visibilidad)
    onCleanup(() => document.removeEventListener('visibilitychange', visibilidad))
    onCleanup(() => bucle.detener())

    const reglas = (cadaPaso) => ({
      cadaPaso,
      ...crearTemporizadores({ cadaPaso }),
      alChocar: crearAlChocar({ cadaPaso, mundo }),
    })

    const motor = {
      ...bucle,
      ...entrada,
      ...reglas(bucle.cadaPaso),
      mundo,
      lienzo,
      ejeX,
      ejeY,
      dibujar,
      hud,
      effect,
      tamMundo: () => registros.tamMundo(),
      /** Desplazamiento actual del dibujo del mundo (la cámara, si hay). */
      vista: () => registros.vista(),
      /**
       * Punto del mundo → punto de la pantalla (para dibujar textos o barras encima de algo).
       * `altura` solo importa en 3D (el plugin «tres» sustituye esta función).
       */
      aPantalla: (pos, altura = 0) => {
        const v = registros.vista() ?? { x: 0, y: 0 }
        return { x: pos.x - v.x, y: pos.y - v.y }
      },
      puntoAlAzar: (margen = 0) => {
        const t = registros.tamMundo()
        return { x: azar(margen, t.ancho - margen), y: azar(margen, t.alto - margen) }
      },
      escena: director.actual,
      pila: director.pila,
      enTransicion,
      /** Cambia de escena (desmonta todas). opciones.transicion sobrescribe la de por defecto. */
      ir: (nombre, datos, opciones = {}) => {
        director.validar(nombre)
        conTransicion(opciones.transicion ?? transicion, () => director.ir(nombre, datos))
      },
      /** Monta una escena encima. Con { congelar: false } la de abajo sigue jugando. */
      abrir: director.abrir,
      /** Cierra la escena de arriba. */
      cerrar: () => director.cerrar(),
      /** El error que congeló el juego, { error, escena }, o null. */
      fallo,
      /**
       * Vuelve a montar la escena de abajo con sus datos, quitando el error si lo hay.
       * Con escenas nuevas las cambia antes: es lo que hace main.js al guardar con Vite.
       */
      recargar: (nuevas = {}) => {
        Object.assign(escenas, nuevas)
        if (fallo.peek()) {
          fallo.set(null)
          bucle.velocidad.set(velocidadAntes)
        }
        const abajo = director.pila.peek()[0]
        if (abajo) director.ir(abajo.nombre, abajo.datos)
      },
      destruir: liberar,
    }

    // Un plugin puede aportar escenas propias (p. ej. «dialogos» trae la suya)
    host.escena = (nombre, fn) => (escenas[nombre] = fn)
    instalarPlugins(plugins, motor, host)

    // Lo que recibe cada escena: el motor, con reglas y teclas que solo actúan
    // mientras la escena está activa, y cerrar() que cierra esa escena en concreto
    const contextoDe = (capa) => {
      const siActiva = (fn) => (...args) => {
        if (capa.activa.peek()) fn(...args)
      }
      const contexto = {
        ...motor,
        ...reglas((fn) => bucle.cadaPaso(siActiva(fn))),
        alPulsar: (codes, fn) => entrada.alPulsar(codes, siActiva(fn)),
        activa: capa.activa,
        cerrar: () => director.cerrar(capa),
        /** La tecla de pausa no pausa mientras esta escena está arriba (título, menús, fin…). */
        sinPausa: () => (capa.sinPausa = true),
      }
      for (const extender of registros.contextos) Object.assign(contexto, extender(contexto, siActiva))
      return contexto
    }

    if (inicial && !registros.esperas.length) director.ir(inicial)
    else if (inicial) {
      Promise.all(registros.esperas)
        .catch((error) => console.error('[motor]', error))
        .finally(() => director.ir(inicial))
    }
    bucle.iniciar()
    return motor
  })
}
