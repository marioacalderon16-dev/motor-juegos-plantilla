/**
 * escenas/fin.js — resultado de la partida. Recibe { gano }. Enter vuelve a jugar.
 */
import { ALTO } from '../config.js'

export function fin(m, { gano }) {
  m.sinPausa()
  m.dibujar(() => {
    m.lienzo.titulo(gano ? '¡Todas las monedas!' : 'Te pillaron', ALTO / 2 - 10, { tamano: 32, color: gano ? '#fde047' : '#f87171' })
    m.lienzo.titulo('Enter para volver a jugar', ALTO / 2 + 28, { tamano: 14, color: '#94a3b8' })
  })
  m.alPulsar('Enter', () => m.ir('juego', {}, { transicion: 0.4 }))
}
