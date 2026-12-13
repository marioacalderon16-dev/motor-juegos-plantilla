/**
 * Emisor de partículas del editor de partículas.
 *   const humo = crearEmisor(HUMO, { x, y })
 *   m.cadaPaso((dt) => humo.avanzar(dt))
 *   m.dibujar(() => humo.dibujar(m.lienzo))
 *   humo.x = ...; humo.rafaga(); humo.activo = false
 * Ángulos en grados (0 = derecha, -90 = arriba), velocidades en px/s.
 */
const hexARgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mezclar = (a, b, k) => a + (b - a) * k
const entre = ([a, b]) => a + Math.random() * (b - a)

export function crearEmisor(config, { x = 0, y = 0 } = {}) {
  const vivas = []
  let pendiente = 0
  let rgb = [hexARgb(config.color[0]), hexARgb(config.color[1])]
  let fuente = config

  const nacer = () => {
    const c = emisor.config
    if (vivas.length >= (c.max ?? 500)) return
    const a = ((c.angulo + (Math.random() - 0.5) * c.apertura) * Math.PI) / 180
    const v = entre(c.velocidad)
    const r = Math.random() * c.area
    const ar = Math.random() * Math.PI * 2
    vivas.push({
      x: emisor.x + Math.cos(ar) * r,
      y: emisor.y + Math.sin(ar) * r,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vida: 0,
      total: entre(c.vida),
    })
  }

  const emisor = {
    x,
    y,
    activo: true,
    config,
    vivas,
    rafaga(n = emisor.config.rafaga) {
      for (let i = 0; i < n; i++) nacer()
    },
    avanzar(dt) {
      const c = emisor.config
      if (emisor.activo && c.ritmo > 0) {
        pendiente += c.ritmo * dt
        while (pendiente >= 1) nacer(), pendiente--
      }
      const roce = Math.exp(-c.friccion * dt)
      for (let i = vivas.length - 1; i >= 0; i--) {
        const p = vivas[i]
        p.vida += dt
        if (p.vida >= p.total) {
          vivas[i] = vivas[vivas.length - 1]
          vivas.pop()
          continue
        }
        p.vx = p.vx * roce + c.viento * dt
        p.vy = p.vy * roce + c.gravedad * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
      }
    },
    dibujar(l) {
      const c = emisor.config
      if (fuente !== c) (rgb = [hexARgb(c.color[0]), hexARgb(c.color[1])]), (fuente = c)
      const ctx = l.ctx
      ctx.save()
      ctx.globalCompositeOperation = c.mezcla === 'suma' ? 'lighter' : 'source-over'
      for (const p of vivas) {
        const k = p.vida / p.total
        const t = Math.max(0.5, mezclar(c.tam[0], c.tam[1], k))
        const [r, g, b] = [0, 1, 2].map((i) => Math.round(mezclar(rgb[0][i], rgb[1][i], k)))
        ctx.globalAlpha = Math.max(0, mezclar(c.opacidad[0], c.opacidad[1], k))
        ctx.fillStyle = `rgb(${r},${g},${b})`
        if (c.forma === 'cuadrado') ctx.fillRect(p.x - t / 2, p.y - t / 2, t, t)
        else if (c.forma === 'chispa') {
          const v = Math.hypot(p.vx, p.vy) || 1
          const largo = Math.max(t, v * 0.04)
          ctx.strokeStyle = ctx.fillStyle
          ctx.lineWidth = t / 2
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - (p.vx / v) * largo, p.y - (p.vy / v) * largo)
          ctx.stroke()
        } else {
          ctx.beginPath()
          ctx.arc(p.x, p.y, t / 2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    },
  }
  return emisor
}
