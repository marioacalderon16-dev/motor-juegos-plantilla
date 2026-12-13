/**
 * entidades/heroe.js — el personaje que maneja el jugador (flechas o WASD, plugin cenital)
 */
import { HEROE } from '../datos/heroe.js'

export const crearHeroe = (m, pos) =>
  m.mundo.crear({
    tipo: 'heroe',
    pos,
    vel: { x: 0, y: 0 },
    caja: { ancho: 18, alto: 18 }, // choca con los muros (plugin mapa)
    control: { x: HEROE.velocidad, y: HEROE.velocidad },
    radio: 9,
    apariencia: { forma: 'circulo', color: HEROE.color },
  })
