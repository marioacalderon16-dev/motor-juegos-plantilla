/**
 * Dibuja un sprite del editor de sprites centrado en (x, y).
 *   pintarSprite(l, SPRITE, x, y, { t, escala, opacidad, giro, voltear })
 * `t` (segundos) elige el fotograma según SPRITE.fps; sin `t`, el primero.
 * Cada fotograma se pinta una sola vez en un canvas aparte y luego solo se copia.
 */
const hojasDe = new WeakMap()

export function pintarSprite(l, sprite, x, y, { t = 0, escala = 2, opacidad = 1, giro = 0, voltear = false } = {}) {
  let hojas = hojasDe.get(sprite)
  if (!hojas) {
    hojas = sprite.fotogramas.map((filas) => {
      const c = document.createElement('canvas')
      c.width = filas[0].length
      c.height = filas.length
      const ctx = c.getContext('2d')
      filas.forEach((fila, py) =>
        [...fila].forEach((ch, px) => {
          if (!sprite.paleta[ch]) return
          ctx.fillStyle = sprite.paleta[ch]
          ctx.fillRect(px, py, 1, 1)
        }),
      )
      return c
    })
    hojasDe.set(sprite, hojas)
  }
  const n = hojas.length
  const img = hojas[((Math.floor(t * (sprite.fps ?? 8)) % n) + n) % n] // también con t < 0
  const w = img.width * escala
  const h = img.height * escala
  l.imagen(img, [0, 0, img.width, img.height], x - w / 2, y - h / 2, w, h, { opacidad, giro, voltear })
}
