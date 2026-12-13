/**
 * motor/plugins/camara.js  —  plugin «camara»
 *
 *   m.camara.seguir(heroe, { suavizado: 8, zonaMuerta: { ancho: 80, alto: 60 }, anticipacion: 0.25 })
 *   m.camara.sacudir(0.5)    añade «trauma» (0..1): tiembla más cuanto más trauma y se calma solo
 *
 * Lo que se dibuja en el mundo se desplaza con la cámara; las capas 'debajo' y 'encima' quedan fijas.
 * Opciones (m.camara.ajustes, se pueden cambiar en cualquier momento):
 *   suavizado         cuánto tarda en alcanzar su sitio (0 = rígida; más alto = más rápida)
 *   zonaMuerta        { ancho, alto } en px: dentro de ese recuadro el objetivo se mueve sin mover la cámara
 *   anticipacion      segundos de velocidad que mira por delante (0 = nada); maxAnticipacion en px
 *   desplazamiento    { x, y } en px: el foco respecto al objetivo (p. ej. ver más hacia arriba)
 *   limites           true: no enseña nada fuera del mundo
 *   sacudidaMax       px de temblor con trauma 1; recuperacion: trauma que pierde por segundo
 */

import { signal, onCleanup } from '../senales.js'
import { limitar } from '../util.js'

export const AJUSTES_CAMARA = {
  suavizado: 8,
  zonaMuerta: { ancho: 0, alto: 0 },
  anticipacion: 0,
  maxAnticipacion: 120,
  desplazamiento: { x: 0, y: 0 },
  limites: true,
  sacudidaMax: 16,
  recuperacion: 1.5,
}

export function crearCamara({ lienzo, tamMundo }) {
  const pos = { x: 0, y: 0 } // esquina de la cámara sin temblor
  const vista = { x: 0, y: 0 } // lo que se dibuja (con temblor)
  const objetivo = signal(null)
  const ajustes = structuredClone(AJUSTES_CAMARA)
  const adelante = { x: 0, y: 0 }
  // Para dibujar ayudas: foco (objetivo + desplazamiento), punto (con anticipación) y destino de la esquina
  const estado = { foco: { x: 0, y: 0 }, punto: { x: 0, y: 0 }, destino: { x: 0, y: 0 }, trauma: 0 }
  let t = 0

  const encajar = (p) => {
    if (!ajustes.limites) return p
    const { ancho, alto } = tamMundo()
    // Si el mundo es más pequeño que la pantalla, se centra
    const ajustar = (v, mundo, pantalla) => (mundo <= pantalla ? (mundo - pantalla) / 2 : limitar(v, 0, mundo - pantalla))
    return { x: ajustar(p.x, ancho, lienzo.ancho), y: ajustar(p.y, alto, lienzo.alto) }
  }

  const calcular = (e) => {
    const d = ajustes.desplazamiento
    estado.foco = { x: e.pos.x + (d?.x ?? 0), y: e.pos.y + (d?.y ?? 0) }
    estado.punto = { x: estado.foco.x + adelante.x, y: estado.foco.y + adelante.y }
    // Zona muerta: la cámara solo se mueve lo justo para que el punto quede dentro del recuadro
    const zm = ajustes.zonaMuerta ?? { ancho: 0, alto: 0 }
    const centro = { x: pos.x + lienzo.ancho / 2, y: pos.y + lienzo.alto / 2 }
    const eje = (c, p, medio) => (p > c + medio ? p - medio : p < c - medio ? p + medio : c)
    const destino = { x: eje(centro.x, estado.punto.x, zm.ancho / 2), y: eje(centro.y, estado.punto.y, zm.alto / 2) }
    estado.destino = encajar({ x: destino.x - lienzo.ancho / 2, y: destino.y - lienzo.alto / 2 })
    return estado.destino
  }

  /** Sigue a la entidad; si se llama dentro de una escena, deja de seguirla al salir. */
  const seguir = (entidad, opciones = {}) => {
    Object.assign(ajustes, structuredClone(opciones))
    objetivo.set(entidad)
    adelante.x = adelante.y = 0
    pos.x = entidad.pos.x - lienzo.ancho / 2
    pos.y = entidad.pos.y - lienzo.alto / 2
    Object.assign(pos, calcular(entidad))
    Object.assign(vista, pos)
    onCleanup(() => {
      objetivo.set(null)
      pos.x = pos.y = vista.x = vista.y = 0
    })
  }

  const sacudir = (trauma = 0.5) => (estado.trauma = Math.min(1, estado.trauma + trauma))

  const actualizar = (dt) => {
    t += dt
    const e = objetivo.peek()
    if (e && !e.eliminada) {
      // La anticipación también se suaviza, para que no salte al cambiar de dirección
      const v = e.vel ?? { x: 0, y: 0 }
      const max = ajustes.maxAnticipacion
      const k = 1 - Math.exp(-4 * dt)
      adelante.x += (limitar(v.x * ajustes.anticipacion, -max, max) - adelante.x) * k
      adelante.y += (limitar(v.y * ajustes.anticipacion, -max, max) - adelante.y) * k
      const destino = calcular(e)
      const s = ajustes.suavizado > 0 ? 1 - Math.exp(-ajustes.suavizado * dt) : 1
      pos.x += (destino.x - pos.x) * s
      pos.y += (destino.y - pos.y) * s
    }
    // Temblor suave (suma de senos), más fuerte con trauma²
    estado.trauma = Math.max(0, estado.trauma - ajustes.recuperacion * dt)
    const fuerza = ajustes.sacudidaMax * estado.trauma ** 2
    vista.x = pos.x + fuerza * (Math.sin(t * 37) * 0.6 + Math.sin(t * 61 + 1) * 0.4)
    vista.y = pos.y + fuerza * (Math.sin(t * 43 + 2) * 0.6 + Math.sin(t * 71 + 3) * 0.4)
  }

  return { pos, vista, objetivo, ajustes, estado, seguir, sacudir, actualizar }
}

export const camara = () => ({
  nombre: 'camara',
  instalar({ motor, sistema, vista }) {
    const c = crearCamara({ lienzo: motor.lienzo, tamMundo: motor.tamMundo })
    sistema('despues', (dt) => c.actualizar(dt))
    vista(() => c.vista)
    return { camara: c }
  },
})
