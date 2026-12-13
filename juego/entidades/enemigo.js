/**
 * entidades/enemigo.js — enemigos con el comportamiento del diseñador de enemigos
 *
 * `clase` es el nombre de un tipo de datos/enemigos.js.
 */
import { moverEnemigo } from '../../herramientas/enemigos/comportamiento.js'
import { ENEMIGOS } from '../datos/enemigos.js'

export const crearEnemigo = (m, pos, clase) =>
  m.mundo.crear({
    tipo: 'enemigo',
    clase,
    pos,
    vel: { x: 0, y: 0 },
    caja: { ancho: ENEMIGOS[clase].tam, alto: ENEMIGOS[clase].tam },
    apariencia: { forma: 'caja', color: ENEMIGOS[clase].color },
  })

/** En cada paso: patrullan, ven, persiguen… (y crean sus balas si disparan). */
export function moverEnemigos(m, heroe, dt) {
  const mapa = m.mapa.peek()
  for (const e of m.mundo.todas('enemigo')) {
    const bala = moverEnemigo(e, ENEMIGOS[e.clase], { objetivo: heroe.pos, mapa, dt })
    if (bala) m.mundo.crear({ tipo: 'bala', ...bala, radio: 3, apariencia: { forma: 'circulo', color: ENEMIGOS[e.clase].color } })
  }
}
