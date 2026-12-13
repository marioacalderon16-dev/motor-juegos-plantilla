/**
 * motor/nucleo.js
 *
 * El corazón del motor sin DOM: sistemas por fases, sistemas base y ganchos para plugins.
 *
 * Fases de cada paso (en este orden):
 *   entrada → fisica → movimiento → despues → animacion
 *
 * Componentes base:
 *   vel: { x, y }, velGiro    movimiento (pos y giro)
 *   limites: { arriba, abajo, izquierda, derecha }   encierra en el mundo (por defecto, todo)
 *   rebota: true              con limites, invierte la velocidad al tocar un borde
 *   tiempos: { nombre: s }    cuentas atrás que bajan solas hasta 0
 *   vida: s                   la entidad desaparece al llegar a 0
 *   salirDePantalla: true     la entidad desaparece al salir del mundo
 */

import { onCleanup } from './senales.js'
import { limitar } from './util.js'

export const FASES = ['entrada', 'fisica', 'movimiento', 'despues', 'animacion']
const MARGEN_SALIDA = 60

export function crearNucleo({ cadaPaso, mundo, ancho, alto, congelado }) {
  const sistemas = Object.fromEntries(FASES.map((fase) => [fase, []]))
  const registros = {
    movedores: [],
    dibujantes: [],
    dibujosMundo: [],
    dibujosEncima: [],
    antesDeDibujar: [],
    contextos: [],
    esperas: [],
    vista: () => ({ x: 0, y: 0 }),
    tamMundo: () => ({ ancho, alto }),
  }

  // Lo registrado dentro de una escena se quita al salir de ella
  const agregar = (lista, item) => {
    lista.push(item)
    onCleanup(() => {
      const i = lista.indexOf(item)
      if (i >= 0) lista.splice(i, 1)
    })
  }

  /** Lo que recibe instalar() de cada plugin (además de `motor`). */
  const host = {
    /** Añade un sistema fn(dt) a una fase. */
    sistema: (fase, fn) => {
      if (!sistemas[fase]) throw new Error(`Fase desconocida: ${fase} (usa ${FASES.join(', ')})`)
      agregar(sistemas[fase], fn)
    },
    /** fn(e, dt) → true si se encarga de mover esa entidad (si no, pos += vel). */
    movedor: (fn) => agregar(registros.movedores, fn),
    /** Dibuja las entidades que tienen `componente` con fn(e, { opacidad, giro }). */
    dibujante: (componente, fn) => agregar(registros.dibujantes, [componente, fn]),
    /** Dibujo en coordenadas del mundo antes de las entidades; fn(vista). */
    dibujarMundo: (fn) => agregar(registros.dibujosMundo, fn),
    /** Dibujo en pantalla por encima de todo (salvo velo y pausa), p. ej. un cursor. */
    dibujarEncima: (fn) => agregar(registros.dibujosEncima, fn),
    /** fn() → true para no dibujar el resto del fotograma (p. ej. pantalla de carga). */
    antesDeDibujar: (fn) => agregar(registros.antesDeDibujar, fn),
    /** Añade funciones al contexto de cada escena: fn(contexto, siActiva) → { … }. */
    contexto: (fn) => agregar(registros.contextos, fn),
    /** La escena inicial espera a esta promesa. */
    esperar: (promesa) => registros.esperas.push(promesa),
    /** Desplazamiento de lo que se dibuja en el mundo: fn() → { x, y }. */
    vista: (fn) => (registros.vista = fn),
    /** Tamaño del mundo: fn() → { ancho, alto }. */
    tamMundo: (fn) => (registros.tamMundo = fn),
  }

  instalarBase(host, mundo, () => registros.tamMundo(), registros.movedores)

  cadaPaso((dt) => {
    if (congelado?.peek()) return
    for (const fase of FASES) for (const fn of sistemas[fase]) fn(dt)
  })

  return { host, registros }
}

function instalarBase({ sistema }, mundo, tamMundo, movedores) {
  const moviles = mundo.consulta('pos', 'vel')
  const limitados = mundo.consulta('limites', 'pos')
  const temporizados = mundo.consulta('tiempos')
  const efimeras = mundo.consulta('vida')
  const salientes = mundo.consulta('salirDePantalla', 'pos')

  sistema('movimiento', (dt) => {
    for (const e of moviles.peek()) {
      if (!movedores.some((mover) => mover(e, dt))) {
        e.pos.x += e.vel.x * dt
        e.pos.y += e.vel.y * dt
      }
      if (e.velGiro) e.giro = (e.giro ?? 0) + e.velGiro * dt
    }
  })

  sistema('despues', (dt) => {
    const { ancho, alto } = tamMundo()

    for (const e of limitados.peek()) {
      const mw = e.caja ? e.caja.ancho / 2 : (e.radio ?? 0)
      const mh = e.caja ? e.caja.alto / 2 : (e.radio ?? 0)
      const { arriba = 0, abajo = alto, izquierda = 0, derecha = ancho } = e.limites
      const x = limitar(e.pos.x, izquierda + mw, derecha - mw)
      const y = limitar(e.pos.y, arriba + mh, abajo - mh)
      if (e.rebota && e.vel) {
        if (x !== e.pos.x) e.vel.x = -e.vel.x
        if (y !== e.pos.y) e.vel.y = -e.vel.y
      }
      e.pos.x = x
      e.pos.y = y
    }

    for (const e of temporizados.peek()) {
      for (const nombre in e.tiempos) e.tiempos[nombre] = Math.max(0, e.tiempos[nombre] - dt)
    }

    for (const e of efimeras.peek()) {
      e.vida -= dt
      if (e.vida <= 0) mundo.eliminar(e)
    }

    for (const e of salientes.peek()) {
      const { x, y } = e.pos
      const fuera = x < -MARGEN_SALIDA || x > ancho + MARGEN_SALIDA || y < -MARGEN_SALIDA || y > alto + MARGEN_SALIDA
      if (fuera) mundo.eliminar(e)
    }
  })
}

/**
 * Instala los plugins (dependencias primero) y añade lo que devuelven al motor.
 * Un plugin es { nombre, requiere?: ['otro'], instalar({ motor, ...host }) → { api } }.
 */
export function instalarPlugins(plugins, motor, host) {
  const porNombre = new Map(plugins.map((p) => [p.nombre, p]))
  for (const p of plugins) {
    for (const r of p.requiere ?? []) {
      if (!porNombre.has(r)) throw new Error(`El plugin «${p.nombre}» necesita el plugin «${r}»`)
    }
  }

  const instalados = new Set()
  const instalar = (p) => {
    if (instalados.has(p.nombre)) return
    instalados.add(p.nombre)
    for (const r of p.requiere ?? []) instalar(porNombre.get(r))
    Object.assign(motor, p.instalar({ ...host, motor }) ?? {})
  }
  plugins.forEach(instalar)
}
