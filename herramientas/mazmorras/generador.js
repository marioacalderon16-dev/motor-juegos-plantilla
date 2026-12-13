/**
 * Genera una mazmorra de salas y pasillos a partir de una semilla (misma semilla, mismo mapa).
 *   const { filas, antorchas } = generarMazmorra({ semilla: 'cripta', ancho: 40, alto: 26 })
 *   m.cargarMapa(filas, { tam: 40, solidos: '#', leyenda: { E: crearEnemigo, C: crearCofre } })
 *
 * filas: '#' muro, '.' suelo, '@' inicio, 'E' enemigo, 'C' cofre
 * antorchas: [{ x, y }] en casillas, sobre suelo y pegadas a un muro
 */
export const OPCIONES = { semilla: 'mazmorra', ancho: 40, alto: 26, salas: 9, tamMin: 4, tamMax: 9, pasillo: 1, enemigos: 2, cofres: 3, antorchas: 2 }

// Números al azar repetibles (mulberry32) a partir de un texto
function azarDe(texto) {
  let h = 1779033703
  for (const c of String(texto)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353)
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generarMazmorra(opciones = {}) {
  const o = { ...OPCIONES, ...opciones }
  const azar = azarDe(o.semilla)
  const entre = (a, b) => a + Math.floor(azar() * (b - a + 1))
  const celdas = Array.from({ length: o.alto }, () => Array(o.ancho).fill('#'))
  const libre = (x, y) => celdas[y]?.[x] === '.'

  // Salas sin solaparse (con un muro de separación)
  const salas = []
  for (let intento = 0; intento < o.salas * 40 && salas.length < o.salas; intento++) {
    const w = entre(o.tamMin, Math.min(o.tamMax, o.ancho - 2))
    const h = entre(o.tamMin, Math.min(o.tamMax, o.alto - 2))
    const x = entre(1, o.ancho - w - 1)
    const y = entre(1, o.alto - h - 1)
    if (salas.some((s) => x <= s.x + s.w && x + w >= s.x - 1 && y <= s.y + s.h && y + h >= s.y - 1)) continue
    salas.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) })
  }
  for (const s of salas) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) celdas[y][x] = '.'

  // Pasillos en L: cada sala con la más cercana de las ya unidas (todas quedan conectadas)
  const cavar = (x, y) => {
    for (let dy = 0; dy < o.pasillo; dy++) for (let dx = 0; dx < o.pasillo; dx++) if (y + dy < o.alto - 1 && x + dx < o.ancho - 1) celdas[y + dy][x + dx] = '.'
  }
  const unir = (a, b) => {
    const primeroX = azar() < 0.5
    const [x1, y1, x2, y2] = [a.cx, a.cy, b.cx, b.cy]
    const esquina = primeroX ? [x2, y1] : [x1, y2]
    for (const [[ax, ay], [bx, by]] of [[[x1, y1], esquina], [esquina, [x2, y2]]]) {
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) cavar(x, ay)
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) cavar(ax, y)
    }
  }
  const distancia = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy)
  for (let i = 1; i < salas.length; i++) unir(salas[i], salas.slice(0, i).sort((a, b) => distancia(a, salas[i]) - distancia(b, salas[i]))[0])
  // Algún pasillo extra para que haya vueltas
  for (let i = 0; i < Math.floor(salas.length / 4); i++) unir(salas[entre(0, salas.length - 1)], salas[entre(0, salas.length - 1)])

  // Contenido: inicio en la primera sala, enemigos y cofres en las demás
  const casillaLibre = (s) => {
    for (let k = 0; k < 30; k++) {
      const [x, y] = [entre(s.x, s.x + s.w - 1), entre(s.y, s.y + s.h - 1)]
      if (celdas[y][x] === '.') return [x, y]
    }
    return null
  }
  const poner = (s, ch) => {
    const c = casillaLibre(s)
    if (c) celdas[c[1]][c[0]] = ch
  }
  if (salas[0]) celdas[salas[0].cy][salas[0].cx] = '@'
  const resto = salas.slice(1)
  for (const s of resto) for (let i = entre(Math.max(0, o.enemigos - 1), o.enemigos); i > 0; i--) poner(s, 'E')
  for (let i = 0; i < o.cofres && resto.length; i++) poner(resto[entre(0, resto.length - 1)], 'C')

  // Antorchas en el borde de cada sala, junto a un muro
  const antorchas = []
  for (const s of salas) {
    const huecos = []
    for (let x = s.x; x < s.x + s.w; x++) huecos.push([x, s.y, 0, -1], [x, s.y + s.h - 1, 0, 1])
    for (let y = s.y + 1; y < s.y + s.h - 1; y++) huecos.push([s.x, y, -1, 0], [s.x + s.w - 1, y, 1, 0])
    const validos = huecos.filter(([x, y, dx, dy]) => libre(x, y) && celdas[y + dy][x + dx] === '#')
    for (let i = 0; i < o.antorchas && validos.length; i++) {
      const [x, y] = validos.splice(entre(0, validos.length - 1), 1)[0]
      if (antorchas.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) < 3)) continue
      antorchas.push({ x, y })
    }
  }

  return { filas: celdas.map((f) => f.join('')), antorchas, salas: salas.length }
}
