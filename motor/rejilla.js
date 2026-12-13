/**
 * motor/rejilla.js
 *
 * Rejilla espacial: reparte entidades por celdas para que un choque solo compare
 * con las que están cerca, en vez de con todas. Se rellena de nuevo en cada paso.
 */

const radioDe = (e) => (e.caja ? Math.max(e.caja.ancho, e.caja.alto) / 2 : (e.radio ?? 0))

// Por debajo de tantas parejas, comparar todo con todo sale más barato que montar la rejilla
export const UMBRAL_REJILLA = 256

export function crearRejilla(tam = 64) {
  const celdas = new Map()
  let maxRadio = 0
  const clave = (cx, cy) => cx * 65536 + cy

  /** Reparte las entidades (por su centro) en celdas. */
  const llenar = (lista) => {
    celdas.clear()
    maxRadio = 0
    for (const e of lista) {
      if (e.eliminada) continue
      const k = clave(Math.floor(e.pos.x / tam), Math.floor(e.pos.y / tam))
      const celda = celdas.get(k)
      if (celda) celda.push(e)
      else celdas.set(k, [e])
      maxRadio = Math.max(maxRadio, radioDe(e))
    }
  }

  /** Llama a fn(otra) por cada entidad que podría tocar a `e`; si fn devuelve false, para. */
  const vecinos = (e, fn) => {
    const alcance = radioDe(e) + maxRadio
    const [x0, x1] = [Math.floor((e.pos.x - alcance) / tam), Math.floor((e.pos.x + alcance) / tam)]
    const [y0, y1] = [Math.floor((e.pos.y - alcance) / tam), Math.floor((e.pos.y + alcance) / tam)]
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const celda = celdas.get(clave(cx, cy))
        if (!celda) continue
        for (const otra of celda) if (fn(otra) === false) return
      }
    }
  }

  return { llenar, vecinos }
}

/**
 * Recorre las parejas (a de grupoA, b de grupoB) que podrían tocarse: todas si son pocas,
 * o solo las cercanas con la rejilla. fn(a, b) devuelve false para pasar al siguiente a.
 */
export function recorrerParejas(grupoA, grupoB, rejilla, fn) {
  if (grupoA.length * grupoB.length < UMBRAL_REJILLA) {
    for (const a of grupoA) {
      if (a.eliminada) continue
      for (const b of grupoB) if (fn(a, b) === false) break
    }
    return
  }
  rejilla.llenar(grupoB)
  for (const a of grupoA) {
    if (!a.eliminada) rejilla.vecinos(a, (b) => fn(a, b))
  }
}
