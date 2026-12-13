/**
 * motor/dom.js
 *
 * Enlaza nodos del DOM con señales: cada nodo se actualiza solo cuando cambia su fuente.
 */

import { effect } from './senales.js'

export function enlazar(selector, fuente) {
  const nodo = document.querySelector(selector)
  if (!nodo) return console.warn(`[hud] No existe ${selector}`)
  effect(() => {
    nodo.textContent = fuente()
  })
}

/** hud({ '[data-puntos]': puntos, '[data-vidas]': () => '♥'.repeat(vidas()) }) */
export function hud(enlaces) {
  for (const [selector, fuente] of Object.entries(enlaces)) enlazar(selector, fuente)
}
