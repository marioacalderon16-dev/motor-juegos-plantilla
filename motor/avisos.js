/**
 * motor/avisos.js
 *
 * Avisos de un plugin para el juego (m.alAtraer('moneda', (moneda, iman) => …)) sin repetir
 * siempre lo mismo. Cada aviso registrado:
 *   - en una escena, solo llega mientras la escena está activa (contexto + siActiva)
 *   - se quita solo al salir de la escena que lo registró (onCleanup)
 *   - lo que cree pertenece a esa escena, no al sistema que avisa (atar)
 *
 *   const avisos = crearAvisos(['alAtraer'], contexto)
 *   avisos.avisar('alAtraer', moneda, iman)        // llama a quien escuche ese componente
 *   return { ...avisos.api }                        // m.alAtraer('moneda', fn) o m.alAtraer(fn)
 */

import { onCleanup, atar } from './senales.js'

export function crearAvisos(nombres, contexto) {
  const listas = Object.fromEntries(nombres.map((nombre) => [nombre, []]))

  const registrar = (nombre, componente, fn, siActiva = (f) => f) => {
    const item = [componente, siActiva(atar(fn))]
    listas[nombre].push(item)
    onCleanup(() => {
      const i = listas[nombre].indexOf(item)
      if (i >= 0) listas[nombre].splice(i, 1)
    })
  }

  // m.alAlgo('componente', fn) solo para entidades con ese componente; m.alAlgo(fn) para todas
  const crearApi = (siActiva) =>
    Object.fromEntries(
      nombres.map((nombre) => [nombre, (a, b) => (typeof a === 'function' ? registrar(nombre, null, a, siActiva) : registrar(nombre, a, b, siActiva))]),
    )

  contexto?.((_, siActiva) => crearApi(siActiva))

  /** Avisa a quien escuche: el primer argumento es la entidad (se filtra por componente). */
  const avisar = (nombre, entidad, ...resto) => {
    for (const [componente, fn] of [...listas[nombre]]) if (!componente || entidad?.[componente]) fn(entidad, ...resto)
  }

  return { avisar, api: crearApi() }
}
