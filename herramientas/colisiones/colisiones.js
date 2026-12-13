/**
 * Cajas de choque y de golpe del editor de colisiones, por fotograma.
 *   CAJAS = { fps, choque: { x, y, ancho, alto }, fotogramas: [{ cuerpo: [...], golpe: [...] }] }
 * Las cajas están en píxeles del sprite y se miden desde su centro, como pintarSprite.
 *
 *   cajasDe(CAJAS, 'golpe', { x, y, t, escala, voltear })  → cajas en el mundo en ese instante
 *   tocan(a, b)                                            → ¿se solapan dos cajas?
 *   choqueDe(CAJAS, escala)                                → { ancho, alto } para el componente `caja`
 */
export function cajasDe(cajas, tipo, { x, y, t = 0, escala = 2, voltear = false }) {
  const n = cajas.fotogramas.length
  const f = cajas.fotogramas[((Math.floor(t * cajas.fps) % n) + n) % n] ?? {}
  return (f[tipo] ?? []).map((c) => ({
    x: x + (voltear ? -(c.x + c.ancho) : c.x) * escala,
    y: y + c.y * escala,
    ancho: c.ancho * escala,
    alto: c.alto * escala,
  }))
}

export const tocan = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto

export const choqueDe = (cajas, escala = 2) => cajas.choque && { ancho: cajas.choque.ancho * escala, alto: cajas.choque.alto * escala }

/** Para depurar: dibuja el contorno de unas cajas. */
export function dibujarCajas(l, lista, color = '#f87171') {
  const ctx = l.ctx
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 1
  for (const c of lista) ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.ancho - 1, c.alto - 1)
  ctx.restore()
}
