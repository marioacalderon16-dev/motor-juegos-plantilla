/**
 * escenas/titulo.js — pantalla de inicio. Enter empieza la partida.
 */
import { TITULO, ALTO } from '../config.js'

export function titulo(m) {
  m.sinPausa()
  m.dibujar(() => {
    m.lienzo.titulo(TITULO, ALTO / 2 - 20, { tamano: 36 })
    m.lienzo.titulo('Recoge las monedas sin que te pillen · Enter para empezar', ALTO / 2 + 24, { tamano: 14, color: '#94a3b8' })
  })
  m.alPulsar('Enter', () => m.ir('juego', {}, { transicion: 0.4 }))
}
