/**
 * motor/almacen.js
 *
 * Señal que se guarda en localStorage cada vez que cambia.
 */

import { signal, effect } from './senales.js'

export function persistente(clave, inicial) {
  let guardado = inicial
  try {
    const texto = localStorage.getItem(clave)
    if (texto !== null) guardado = JSON.parse(texto)
  } catch {}

  const valor = signal(guardado)
  effect(() => {
    const actual = valor()
    try {
      localStorage.setItem(clave, JSON.stringify(actual))
    } catch {}
  })
  return valor
}
