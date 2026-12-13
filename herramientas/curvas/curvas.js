/**
 * Curvas de movimiento (suavizados) y trayectorias.
 *
 *   const f = curva('rebote')               // o curva([0.3, -0.4, 0.6, 1.4]) (bézier como en CSS)
 *   f(0.5)                                  // progreso 0..1 → valor (puede pasarse de 0..1)
 *
 *   const r = crearRuta([[100, 100], [300, 60], [400, 200]], { cerrada: false })
 *   r.en(0.5)                               // { x, y, angulo } a mitad del recorrido (por distancia)
 *
 *   recorrer(m, entidad, { ruta: r, curva: 'suave', duracion: 2, modo: 'idaVuelta', orientar: true })
 *   modo: una | bucle | idaVuelta. Devuelve parar(). Con orientar, pone e.giro según la dirección.
 */

const rebote = (t) => {
  const [n, d] = [7.5625, 2.75]
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}
export const CURVAS = {
  lineal: (t) => t,
  suave: (t) => t * t * (3 - 2 * t),
  entrada: (t) => t * t * t,
  salida: (t) => 1 - (1 - t) ** 3,
  'entrada-salida': (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  atras: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
  'atras-salida': (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  elastico: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  rebote,
  escalones: (t) => Math.min(1, Math.floor(t * 5) / 4),
}

/** Bézier cúbica de (0,0) a (1,1) con controles (x1,y1) y (x2,y2): x → y por Newton y bisección. */
export function bezier(x1, y1, x2, y2) {
  const eje = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3
  const deriv = (a, b, s) => 3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s * s
  return (x) => {
    if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1
    let s = x
    for (let i = 0; i < 6; i++) {
      const d = deriv(x1, x2, s)
      if (Math.abs(d) < 1e-6) break
      s -= (eje(x1, x2, s) - x) / d
    }
    if (s < 0 || s > 1 || Math.abs(eje(x1, x2, s) - x) > 1e-4) {
      let [lo, hi] = [0, 1]
      for (let i = 0; i < 30; i++) (s = (lo + hi) / 2), eje(x1, x2, s) < x ? (lo = s) : (hi = s)
    }
    return eje(y1, y2, s)
  }
}

export const curva = (def = 'lineal') => (typeof def === 'function' ? def : Array.isArray(def) ? bezier(...def) : (CURVAS[def] ?? CURVAS.lineal))

/** Ruta suave (Catmull-Rom) que pasa por los puntos, recorrida por distancia (velocidad uniforme). */
export function crearRuta(puntos, { cerrada = false, muestras = 24 } = {}) {
  const p = puntos.map(([x, y]) => ({ x, y }))
  if (p.length < 2) return { largo: 0, en: () => ({ ...(p[0] ?? { x: 0, y: 0 }), angulo: 0 }), puntos: p, muestras: p }
  const n = p.length
  const tramos = cerrada ? n : n - 1
  const punto = (i) => (cerrada ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))])
  const catmull = (i, s) => {
    const [a, b, c, d] = [punto(i - 1), punto(i), punto(i + 1), punto(i + 2)]
    const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * s + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * s * s + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * s ** 3)
    return { x: f('x'), y: f('y') }
  }
  // Tabla de puntos con su distancia acumulada
  const tabla = [{ ...p[0], d: 0 }]
  for (let i = 0; i < tramos; i++)
    for (let k = 1; k <= muestras; k++) {
      const q = catmull(i, k / muestras)
      const prev = tabla.at(-1)
      tabla.push({ ...q, d: prev.d + Math.hypot(q.x - prev.x, q.y - prev.y) })
    }
  const largo = tabla.at(-1).d
  const en = (t) => {
    // Fuera de 0..1 (curvas que se pasan, como «atras» o «elastico») sigue en línea recta
    const fuera = t < 0 ? [tabla[0], tabla[1], t * largo] : t > 1 ? [tabla.at(-2), tabla.at(-1), (t - 1) * largo] : null
    if (fuera) {
      const [a, b, sobra] = fuera
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const base = t < 0 ? a : b
      return { x: base.x + ((b.x - a.x) / l) * sobra, y: base.y + ((b.y - a.y) / l) * sobra, angulo: Math.atan2(b.y - a.y, b.x - a.x) }
    }
    const d = t * largo
    let [lo, hi] = [0, tabla.length - 1]
    while (hi - lo > 1) {
      const medio = (lo + hi) >> 1
      tabla[medio].d < d ? (lo = medio) : (hi = medio)
    }
    const [a, b] = [tabla[lo], tabla[hi]]
    const k = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angulo: Math.atan2(b.y - a.y, b.x - a.x) }
  }
  return { largo, en, puntos: p, muestras: tabla }
}

/** Mueve la entidad por la ruta en cada paso de la escena. */
export function recorrer(m, e, { ruta, curva: def = 'lineal', duracion = 2, modo = 'bucle', orientar = false, alTerminar } = {}) {
  const f = curva(def)
  let t = 0
  let activo = true
  m.cadaPaso((dt) => {
    if (!activo) return
    t += dt / duracion
    let k
    if (modo === 'una') {
      if (t >= 1) ((t = 1), (activo = false), alTerminar?.())
      k = t
    } else if (modo === 'idaVuelta') k = 1 - Math.abs(1 - (t % 2))
    else k = t % 1
    const q = ruta.en(f(k))
    e.pos.x = q.x
    e.pos.y = q.y
    if (orientar) e.giro = q.angulo + (modo === 'idaVuelta' && t % 2 > 1 ? Math.PI : 0)
  })
  return () => (activo = false)
}
