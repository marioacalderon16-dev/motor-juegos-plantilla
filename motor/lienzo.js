/**
 * motor/lienzo.js
 *
 * Canvas 2D con resolución lógica fija, nítido en pantallas de alta densidad.
 * Todas las primitivas aceptan { opacidad, giro }. Para interfaz: panel (caja redondeada) y barra.
 */

export function crearLienzo(canvas, { ancho, alto }) {
  const ctx = canvas.getContext('2d')
  canvas.style.aspectRatio = `${ancho} / ${alto}`
  /**
   * Píxeles reales por píxel lógico: la densidad de la pantalla × `factor`. Si el canvas se ve
   * más grande que ancho × alto (p. ej. el plugin «pantalla» lo ajusta a la ventana), sube el
   * factor para que siga nítido. Se dibuja siempre en coordenadas lógicas.
   */
  const resolucion = (factor = 1) => {
    const escala = (globalThis.devicePixelRatio || 1) * factor
    canvas.width = Math.round(ancho * escala)
    canvas.height = Math.round(alto * escala)
    ctx.setTransform(escala, 0, 0, escala, 0, 0)
    ctx.imageSmoothingEnabled = false // pixel art nítido al escalar
  }
  resolucion()

  // Dibuja con el origen en (x, y), rotado y con opacidad; restaura el estado al terminar
  const conTransformacion = (x, y, { opacidad = 1, giro = 0 }, fn) => {
    ctx.save()
    ctx.globalAlpha = opacidad
    ctx.translate(x, y)
    if (giro) ctx.rotate(giro)
    fn()
    ctx.restore()
  }

  const rect = (x, y, w, h, color, opciones = {}) =>
    conTransformacion(x, y, opciones, () => {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, w, h)
    })

  // 'transparent' deja ver lo que haya debajo del canvas (p. ej. el 3D del plugin «tres»)
  const limpiar = (color) => (color === 'transparent' ? ctx.clearRect(0, 0, ancho, alto) : rect(0, 0, ancho, alto, color))

  const circulo = (x, y, r, color, opciones = {}) =>
    conTransformacion(x, y, opciones, () => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
    })

  /** Polígono con puntos relativos a (x, y): [[0, -10], [8, 8], [-8, 8]] */
  const forma = (x, y, puntos, color, opciones = {}) =>
    conTransformacion(x, y, opciones, () => {
      ctx.fillStyle = color
      ctx.beginPath()
      for (const [px, py] of puntos) ctx.lineTo(px, py)
      ctx.closePath()
      ctx.fill()
    })

  const estrella = (x, y, r, color, { picos = 5, interior = 0.45, ...opciones } = {}) => {
    const puntos = Array.from({ length: picos * 2 }, (_, i) => {
      const radio = i % 2 ? r * interior : r
      const angulo = (i * Math.PI) / picos - Math.PI / 2
      return [Math.cos(angulo) * radio, Math.sin(angulo) * radio]
    })
    forma(x, y, puntos, color, opciones)
  }

  const texto = (contenido, x, y, { color = '#fff', tamano = 16, alinear = 'left', opacidad = 1 } = {}) =>
    conTransformacion(x, y, { opacidad }, () => {
      ctx.fillStyle = color
      ctx.font = `600 ${tamano}px system-ui, sans-serif`
      ctx.textAlign = alinear
      ctx.fillText(contenido, 0, 0)
    })

  /** Dibuja el recorte (sx, sy, sw, sh) de una imagen en (x, y, w, h). */
  const imagen = (img, [sx, sy, sw, sh], x, y, w, h, { voltear = false, opacidad = 1, giro = 0 } = {}) =>
    conTransformacion(x + w / 2, y + h / 2, { opacidad, giro }, () => {
      if (voltear) ctx.scale(-1, 1)
      ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h)
    })

  /**
   * Caja con esquinas redondeadas y borde, para paneles de interfaz.
   * panel(x, y, w, h, { color, borde, grosor, radio, opacidad })
   */
  const panel = (x, y, w, h, { color = '#0f172a', borde = null, grosor = 1, radio = 6, opacidad = 1 } = {}) =>
    conTransformacion(x, y, { opacidad }, () => {
      ctx.beginPath()
      ctx.roundRect(0, 0, w, h, radio)
      ctx.fillStyle = color
      ctx.fill()
      if (!borde) return
      ctx.lineWidth = grosor
      ctx.strokeStyle = borde
      ctx.stroke()
    })

  /**
   * Barra de progreso (vida, maná, experiencia…): fondo y parte llena según valor/maximo.
   * barra(x, y, w, h, valor, maximo, { color, fondo, radio, borde })
   */
  const barra = (x, y, w, h, valor, maximo, { color = '#4ade80', fondo = '#0b1120', radio = h / 2, borde = null } = {}) => {
    panel(x, y, w, h, { color: fondo, radio, borde })
    const lleno = Math.max(0, Math.min(1, maximo ? valor / maximo : 0)) * w
    if (lleno > 0) panel(x, y, Math.max(lleno, radio * 2), h, { color, radio })
  }

  /** Arco de circunferencia (un tajo, un anillo): de `desde` a `hasta` en radianes. */
  const arco = (x, y, r, desde, hasta, color, { grosor = 2, opacidad = 1 } = {}) =>
    conTransformacion(x, y, { opacidad }, () => {
      ctx.strokeStyle = color
      ctx.lineWidth = grosor
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(0, 0, r, desde, hasta)
      ctx.stroke()
    })

  /** Círculo de luz o niebla que se difumina hacia fuera. `color` como '120, 110, 150' (rgb). */
  const resplandor = (x, y, r, color, opacidad = 1) =>
    conTransformacion(x, y, {}, () => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, `rgba(${color}, ${opacidad})`)
      g.addColorStop(1, `rgba(${color}, 0)`)
      ctx.fillStyle = g
      ctx.fillRect(-r, -r, r * 2, r * 2)
    })

  /** Texto centrado horizontalmente en el lienzo. */
  const titulo = (contenido, y, opciones = {}) => texto(contenido, ancho / 2, y, { alinear: 'center', ...opciones })

  return { canvas, ctx, ancho, alto, resolucion, limpiar, rect, circulo, forma, estrella, arco, resplandor, imagen, texto, titulo, panel, barra }
}
