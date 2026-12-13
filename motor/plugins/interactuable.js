/**
 * motor/plugins/interactuable.js  —  plugin «interactuable»
 *
 * Cosas con las que se interactúa de cerca con una tecla: cofres, puertas, personajes que hablan.
 * El plugin dice qué está al alcance y lo muestra; qué pasa al pulsar lo decide el juego:
 *
 *   m.alPulsar('KeyE', () => {
 *     const cosa = m.cercano()
 *     if (cosa?.tipo === 'cofre') abrirCofre(partida, cosa)
 *   })
 *
 *   interactuable: { texto, distancia }   cerca de él se ve «[E] texto» (sin texto, nada);
 *                                         distancia: margen entre bordes (24)
 *   tecla: 'KeyE'                         (opción) la tecla que se muestra en la etiqueta
 *   quien: 'control'                      (opción) componente de quien interactúa (el jugador)
 *
 *   m.cercano()                           el interactuable más cercano al alcance (o null)
 *
 * La etiqueta se dibuja en pantalla con m.aPantalla: vale en 2D y en 3D.
 *
 * Guía: docs/plugins.md
 */

import { signal } from '../senales.js'

// Valores por defecto del componente: el juego solo escribe lo que cambia
const INTERACTUABLE = { texto: '', distancia: 24 }

const tamano = (e) => (e.caja ? Math.max(e.caja.ancho, e.caja.alto) / 2 : (e.radio ?? 0))

export const interactuable = ({ tecla = 'KeyE', quien = 'control' } = {}) => ({
  nombre: 'interactuable',
  instalar({ motor, sistema, dibujarEncima }) {
    const { mundo } = motor
    const cosas = mundo.consulta('interactuable', 'pos')
    const actores = mundo.consulta(quien, 'pos')
    const cercano = signal(null)

    sistema('despues', () => {
      const actor = actores.peek()[0]
      let mejor = null
      let menor = Infinity
      for (const e of actor ? cosas.peek() : []) {
        const c = { ...INTERACTUABLE, ...e.interactuable }
        const d = Math.hypot(e.pos.x - actor.pos.x, e.pos.y - actor.pos.y) - tamano(e) - tamano(actor)
        if (d <= c.distancia && d < menor) [mejor, menor] = [e, d]
      }
      if (cercano.peek() !== mejor) cercano.set(mejor)
    })

    dibujarEncima(() => {
      const e = cercano.peek()
      if (!e?.interactuable?.texto || e.eliminada || !motor.lienzo.panel) return
      const texto = `[${tecla.replace(/^Key/, '')}] ${e.interactuable.texto}`
      const p = motor.aPantalla(e.pos, tamano(e) * 2)
      const ancho = texto.length * 8 + 16
      // Encima de la entidad; si no cabe en pantalla, debajo
      const arriba = p.y - tamano(e) - 30
      const y = arriba >= 4 ? arriba : p.y + tamano(e) + 8
      motor.lienzo.panel(p.x - ancho / 2, y, ancho, 22, { color: '#0f172acc', borde: '#facc15' })
      motor.lienzo.texto(texto, p.x, y + 15, { alinear: 'center', tamano: 13, color: '#fde68a' })
    })

    // Fuera de un sistema, sin suscribirse: así m.cercano() vale en cualquier sitio
    return { cercano: () => cercano.peek() }
  },
})
