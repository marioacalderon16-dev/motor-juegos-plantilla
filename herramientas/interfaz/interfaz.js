/**
 * Dibuja una interfaz del editor de interfaz encima del juego.
 *   m.dibujar(() => dibujarInterfaz(m.lienzo, INTERFAZ, { vida, vidaMax, puntos }), { capa: 'encima' })
 *
 * Cada elemento tiene x, y, w, h y su tipo:
 *   panel   color, borde, radio, opacidad
 *   barra   valor, maximo, color, fondo, radio
 *   texto   texto (con {variable}), color, alinear: left | center | right
 *   iconos  valor, maximo, forma: corazon | estrella | circulo | caja, color, vacio
 *   anillo  valor, maximo, color, fondo, grosor
 * `valor` y `maximo` son un número o el nombre de un dato.
 */
const leer = (datos, v) => (typeof v === 'number' ? v : Number.isFinite(+v) && v !== '' ? +v : (datos[v] ?? 0))
const rellenar = (texto, datos) =>
  texto.replace(/\{(\w+)\}/g, (_, k) => {
    const v = datos[k]
    return typeof v === 'number' ? String(Math.round(v)) : (v ?? '')
  })

function icono(ctx, forma, x, y, t, color) {
  const r = t / 2
  ctx.fillStyle = color
  ctx.beginPath()
  if (forma === 'corazon') {
    ctx.moveTo(x + r, y + t * 0.9)
    ctx.bezierCurveTo(x - t * 0.1, y + t * 0.5, x, y - t * 0.05, x + r, y + t * 0.28)
    ctx.bezierCurveTo(x + t, y - t * 0.05, x + t * 1.1, y + t * 0.5, x + r, y + t * 0.9)
  } else if (forma === 'estrella') {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2
      const d = i % 2 ? r * 0.45 : r
      ctx.lineTo(x + r + Math.cos(a) * d, y + r + Math.sin(a) * d)
    }
  } else if (forma === 'circulo') ctx.arc(x + r, y + r, r * 0.85, 0, Math.PI * 2)
  else ctx.rect(x + t * 0.1, y + t * 0.1, t * 0.8, t * 0.8)
  ctx.fill()
}

export function dibujarInterfaz(l, elementos, datos = {}) {
  const ctx = l.ctx
  for (const e of elementos) {
    if (e.tipo === 'panel') l.panel(e.x, e.y, e.w, e.h, { color: e.color, borde: e.borde || null, radio: e.radio, opacidad: e.opacidad ?? 1 })
    else if (e.tipo === 'barra') l.barra(e.x, e.y, e.w, e.h, leer(datos, e.valor), leer(datos, e.maximo), { color: e.color, fondo: e.fondo, radio: Math.min(e.radio ?? e.h / 2, e.h / 2) })
    else if (e.tipo === 'texto') {
      const x = e.alinear === 'center' ? e.x + e.w / 2 : e.alinear === 'right' ? e.x + e.w : e.x
      l.texto(rellenar(e.texto, datos), x, e.y + e.h * 0.8, { tamano: e.h * 0.85, color: e.color, alinear: e.alinear ?? 'left' })
    } else if (e.tipo === 'iconos') {
      const [valor, maximo] = [leer(datos, e.valor), leer(datos, e.maximo)]
      const t = e.h
      const hueco = maximo > 1 ? Math.max(0, (e.w - t * maximo) / (maximo - 1)) : 0
      for (let i = 0; i < maximo; i++) icono(ctx, e.forma, e.x + i * (t + hueco), e.y, t, i < valor ? e.color : e.vacio)
    } else if (e.tipo === 'anillo') {
      const r = Math.min(e.w, e.h) / 2 - (e.grosor ?? 6) / 2
      const [cx, cy] = [e.x + e.w / 2, e.y + e.h / 2]
      const k = Math.max(0, Math.min(1, leer(datos, e.valor) / (leer(datos, e.maximo) || 1)))
      l.arco(cx, cy, r, 0, Math.PI * 2, e.fondo, { grosor: e.grosor })
      if (k > 0) l.arco(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2, e.color, { grosor: e.grosor })
    }
  }
}
