/**
 * motor/entrada.js
 *
 * Teclado como señales: cada tecla (por `code`, p. ej. 'ArrowLeft', 'KeyW', 'Space')
 * es una señal booleana que se crea la primera vez que alguien la pide.
 */

import { signal, computed, effect, untrack, onCleanup, atar } from './senales.js'

export function crearEntrada(objetivo = window) {
  const teclas = new Map()

  const tecla = (code) => {
    if (!teclas.has(code)) teclas.set(code, signal(false))
    return teclas.get(code)
  }

  /** ¿Está pulsada alguna de estas teclas? (reactivo) */
  const pulsada = (...codes) => codes.some((code) => tecla(code)())

  /** Eje -1..1 a partir de dos grupos de teclas: eje(['ArrowLeft','KeyA'], ['ArrowRight','KeyD']) */
  const eje = (negativas, positivas) =>
    computed(() => (pulsada(...positivas) ? 1 : 0) - (pulsada(...negativas) ? 1 : 0))

  /**
   * Llama a fn al pulsar cualquiera de las teclas (una vez por pulsación).
   * Una tecla que ya estaba pulsada al registrarse no cuenta hasta soltarla.
   */
  const alPulsar = (codes, fn) => {
    const lista = [].concat(codes)
    const reaccionar = atar(fn)
    let previo = untrack(() => pulsada(...lista))
    return effect(() => {
      const ahora = pulsada(...lista)
      if (ahora && !previo) untrack(reaccionar)
      previo = ahora
    })
  }

  const abajo = (e) => {
    if (teclas.has(e.code) || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    tecla(e.code).set(true)
  }
  const arriba = (e) => tecla(e.code).set(false)
  // Al perder el foco no llega el keyup: soltamos todo
  const soltarTodo = () => teclas.forEach((s) => s.set(false))

  objetivo.addEventListener('keydown', abajo)
  objetivo.addEventListener('keyup', arriba)
  objetivo.addEventListener('blur', soltarTodo)
  onCleanup(() => {
    objetivo.removeEventListener('keydown', abajo)
    objetivo.removeEventListener('keyup', arriba)
    objetivo.removeEventListener('blur', soltarTodo)
  })

  return { tecla, pulsada, eje, alPulsar, soltarTodo }
}
