/**
 * motor/transiciones.js
 *
 * Fundido a negro: `velo` sube de 0 a 1, se hace el cambio y vuelve a 0.
 * Corre en tiempo simulado; mientras dura, se ignoran otros cambios con transición.
 */

import { signal } from './senales.js'

export function crearTransiciones({ cadaPaso }) {
  const velo = signal(0)
  let fundido = null

  cadaPaso((dt) => {
    if (!fundido) return
    fundido.t += dt
    const mitad = fundido.total / 2
    if (!fundido.hecho && fundido.t >= mitad) {
      fundido.hecho = true
      fundido.cambio()
    }
    if (fundido.t >= fundido.total) {
      fundido = null
      velo.set(0)
      return
    }
    velo.set(fundido.t < mitad ? fundido.t / mitad : 1 - (fundido.t - mitad) / mitad)
  })

  /** Ejecuta `cambio` a mitad de un fundido de `segundos` (o al instante si es 0). */
  const conTransicion = (segundos, cambio) => {
    if (!segundos) return cambio()
    if (fundido) return
    fundido = { t: 0, total: segundos, cambio, hecho: false }
  }

  return { velo, conTransicion, enTransicion: () => fundido !== null }
}
