/**
 * motor/bucle.js
 *
 * Bucle de juego con paso fijo. No llama a nadie: solo escribe señales.
 * - `paso` cambia en cada paso fijo de simulación (física, lógica).
 * - `fotograma` cambia una vez por frame, después de los pasos (dibujo).
 * Los sistemas son effects suscritos a esas señales (ver cadaPaso / cadaFotograma).
 */

import { signal, effect, untrack, lote, atar } from './senales.js'

const siempreCambia = { igual: () => false }

export function crearBucle({
  dt = 1 / 60,
  maxDelta = 0.25,
  raf = (fn) => requestAnimationFrame(fn),
  caf = (id) => cancelAnimationFrame(id),
  ahora = () => performance.now(),
} = {}) {
  const paso = signal(null, siempreCambia)
  const fotograma = signal(null, siempreCambia)
  const pausado = signal(false)
  const corriendo = signal(false)
  const fps = signal(0)
  const tiempo = signal(0) // segundos simulados (no avanza en pausa)
  // Velocidad del tiempo simulado: 1 normal, 0.3 cámara lenta, 0 congelado sin pantalla de pausa
  const velocidad = signal(1)

  let acumulado = 0
  let ultimo = 0
  let idFrame = 0
  let ciclo = 0
  let n = 0
  let framesFps = 0
  let tiempoFps = 0

  const simular = (segundos) => {
    const inicio = ciclo
    acumulado += segundos
    while (acumulado >= dt) {
      // Un sistema puede detener o pausar el bucle durante el paso anterior.
      if (inicio !== ciclo || pausado.peek() || !velocidad.peek()) return (acumulado = 0)
      acumulado -= dt
      n++
      lote(() => {
        tiempo.set(n * dt)
        paso.set({ dt, n })
      })
    }
  }

  const avanzar = (segundos) => {
    if (!pausado.peek()) simular(segundos * velocidad.peek())
    fotograma.set({ dt: segundos, alfa: acumulado / dt })
  }

  const vuelta = (t) => {
    const inicio = ciclo
    const delta = Math.min((t - ultimo) / 1000, maxDelta)
    ultimo = t
    avanzar(delta)

    framesFps++
    tiempoFps += delta
    if (tiempoFps >= 0.5) {
      fps.set(Math.round(framesFps / tiempoFps))
      framesFps = tiempoFps = 0
    }
    if (inicio === ciclo && corriendo.peek()) idFrame = raf(vuelta)
  }

  const iniciar = () => {
    if (corriendo.peek()) return
    corriendo.set(true)
    ultimo = ahora()
    idFrame = raf(vuelta)
  }

  const detener = () => {
    if (!corriendo.peek()) return
    ciclo++
    caf(idFrame)
    corriendo.set(false)
  }

  // Effect que ignora su primera ejecución (la señal ya tiene el valor anterior)
  const alCambiar = (fuente, fn) => {
    const reaccionar = atar(fn)
    let primera = true
    return effect(() => {
      const valor = fuente()
      if (primera) {
        primera = false
        return
      }
      untrack(() => reaccionar(valor))
    })
  }

  return {
    paso,
    fotograma,
    pausado,
    velocidad,
    corriendo,
    fps,
    tiempo,
    iniciar,
    detener,
    avanzar,
    alternarPausa: () => pausado.update((p) => !p),
    /** Sistema de simulación: fn(dt, n) en cada paso fijo. */
    cadaPaso: (fn) => alCambiar(paso, (p) => fn(p.dt, p.n)),
    /** Sistema de dibujo: fn(dt, alfa) una vez por frame. */
    cadaFotograma: (fn) => alCambiar(fotograma, (f) => fn(f.dt, f.alfa)),
  }
}
