/**
 * juegos/editor-mapas/editor.js — editor de mapas de texto para el plugin «mapa»
 *
 * Pintas casillas, copias el código (filas, colores y leyenda) y lo pegas en m.cargarMapa().
 * «Probar» abre el mapa en el motor de verdad con un héroe que se mueve por él.
 * Todo se guarda solo en el navegador (localStorage).
 */

import { probar, cerrarPrueba, pruebaAbierta } from './prueba.js'

const GUARDADO = 'editor-mapas'
const CASILLA = 28 // píxeles por casilla en el editor
const TIPOS = { suelo: 'Suelo', solido: 'Sólido', entidad: 'Entidad', inicio: 'Inicio' }

const PALETA_INICIAL = [
  { ch: '.', nombre: 'suelo', color: '#1e293b', tipo: 'suelo' },
  { ch: '#', nombre: 'pared', color: '#475569', tipo: 'solido' },
  { ch: ',', nombre: 'hierba', color: '#14532d', tipo: 'suelo' },
  { ch: '~', nombre: 'agua', color: '#1d4ed8', tipo: 'solido' },
  { ch: '@', nombre: 'inicio', color: '#38bdf8', tipo: 'inicio' },
  { ch: 'C', nombre: 'cofre', color: '#b45309', tipo: 'entidad' },
  { ch: 'E', nombre: 'enemigo', color: '#dc2626', tipo: 'entidad' },
]

// ─── Estado ──────────────────────────────────────────────────────────────

const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null')
const estado = {
  paleta: guardado?.paleta ?? PALETA_INICIAL,
  celdas: guardado?.celdas ?? conBordes(vacias(16, 10, '.')),
  elegido: '#',
  herramienta: 'lapiz',
}
const deshacer = []
const rehacer = []

function vacias(columnas, filas, ch) {
  return Array.from({ length: filas }, () => Array(columnas).fill(ch))
}
function conBordes(celdas) {
  const f = celdas.length - 1
  const c = celdas[0].length - 1
  return celdas.map((fila, y) => fila.map((ch, x) => (x === 0 || y === 0 || x === c || y === f ? '#' : ch)))
}

const simbolo = (ch) => estado.paleta.find((s) => s.ch === ch)
/** El suelo que más se usa en el mapa: va debajo de las entidades y es lo que deja el borrador. */
function fondo() {
  const cuenta = {}
  for (const ch of estado.celdas?.flat() ?? []) if (simbolo(ch)?.tipo === 'suelo') cuenta[ch] = (cuenta[ch] ?? 0) + 1
  const masUsado = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0]
  return masUsado ?? estado.paleta.find((s) => s.tipo === 'suelo')?.ch ?? '.'
}
const copiaCeldas = () => estado.celdas.map((fila) => [...fila])

/** Guarda una foto para deshacer (antes de cada cambio). */
function recordar() {
  deshacer.push(copiaCeldas())
  if (deshacer.length > 100) deshacer.shift()
  rehacer.length = 0
}

function guardar() {
  localStorage.setItem(GUARDADO, JSON.stringify({ paleta: estado.paleta, celdas: estado.celdas }))
}

// ─── Herramientas ────────────────────────────────────────────────────────

const pintar = (c, f, ch) => {
  if (estado.celdas[f]?.[c] === undefined) return
  // Solo puede haber un inicio: pintar otro mueve el anterior
  if (simbolo(ch)?.tipo === 'inicio') estado.celdas.forEach((fila) => fila.forEach((x, i) => x === ch && (fila[i] = fondo())))
  estado.celdas[f][c] = ch
}

function rellenar(c, f, ch) {
  const original = estado.celdas[f][c]
  if (original === ch) return
  const pendientes = [[c, f]]
  while (pendientes.length) {
    const [x, y] = pendientes.pop()
    if (estado.celdas[y]?.[x] !== original) continue
    estado.celdas[y][x] = ch
    pendientes.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
  }
}

function rectangulo(desde, hasta, ch) {
  const [x0, x1] = [Math.min(desde.c, hasta.c), Math.max(desde.c, hasta.c)]
  const [y0, y1] = [Math.min(desde.f, hasta.f), Math.max(desde.f, hasta.f)]
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) pintar(x, y, ch)
}

function redimensionar(columnas, filas) {
  recordar()
  estado.celdas = Array.from({ length: filas }, (_, y) => Array.from({ length: columnas }, (_, x) => estado.celdas[y]?.[x] ?? fondo()))
  cambio()
}

// ─── Código ──────────────────────────────────────────────────────────────

function generarCodigo() {
  const filas = estado.celdas.map((fila) => `  '${fila.join('')}',`).join('\n')
  const usados = new Set(estado.celdas.flat())
  const suelo = simbolo(fondo())?.color ?? '#000'
  const colores = estado.paleta
    .filter((s) => usados.has(s.ch))
    .map((s) => `  ${JSON.stringify(s.ch)}: '${s.tipo === 'suelo' || s.tipo === 'solido' ? s.color : suelo}',`)
    .join('\n')
  const solidos = estado.paleta.filter((s) => s.tipo === 'solido').map((s) => s.ch).join('')
  const conEntidad = estado.paleta.filter((s) => usados.has(s.ch) && (s.tipo === 'entidad' || s.tipo === 'inicio'))
  const leyenda = conEntidad.map((s) => `//     ${JSON.stringify(s.ch)}: (pos) => crear${nombreFuncion(s.nombre)}(m, pos),`).join('\n')
  return [
    `export const MAPA = [\n${filas}\n]`,
    '',
    `export const COLORES = {\n${colores}\n}`,
    '',
    '// En la escena:',
    `// m.cargarMapa(MAPA, {`,
    `//   tam: 40,`,
    `//   solidos: ${JSON.stringify(solidos)},`,
    `//   colores: COLORES,`,
    ...(leyenda ? ['//   leyenda: {', leyenda, '//   },'] : []),
    '// })',
  ].join('\n')
}

const nombreFuncion = (nombre) =>
  nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() + p.slice(1))
    .join('') || 'Cosa'

/** Lee las filas entre comillas de un texto (un array de un juego) y las carga. */
function importar(texto) {
  const filas = [...texto.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`\n]*)`/g)].map((r) => r[1] ?? r[2] ?? r[3])
  // Se queda con el bloque más largo de filas consecutivas de la misma anchura aproximada
  const utiles = filas.filter((f) => f.length > 1)
  if (!utiles.length) return alert('No encuentro filas entre comillas')
  const columnas = Math.max(...utiles.map((f) => f.length))
  recordar()
  estado.celdas = utiles.map((f) => [...f.padEnd(columnas, ' ')])
  for (const ch of new Set(estado.celdas.flat())) if (!simbolo(ch)) estado.paleta.push(nuevoSimbolo(ch))
  cambio()
  dibujarPaleta()
}

function nuevoSimbolo(ch) {
  const tono = (ch.charCodeAt(0) * 47) % 360
  return { ch, nombre: ch === ' ' ? 'vacío' : ch, color: `hsl(${tono} 60% 45%)`, tipo: /[A-Za-z]/.test(ch) ? 'entidad' : 'suelo' }
}

// ─── Interfaz ────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id)
const canvas = $('rejilla')
const ctx = canvas.getContext('2d')
let arrastre = null // { desde, hasta, ch } mientras se pinta un rectángulo

function dibujarRejilla() {
  const filas = estado.celdas.length
  const columnas = estado.celdas[0].length
  const escala = devicePixelRatio || 1
  canvas.width = columnas * CASILLA * escala
  canvas.height = filas * CASILLA * escala
  canvas.style.width = `${columnas * CASILLA}px`
  canvas.style.height = `${filas * CASILLA}px`
  ctx.setTransform(escala, 0, 0, escala, 0, 0)
  const suelo = simbolo(fondo())?.color ?? '#000'
  estado.celdas.forEach((fila, f) =>
    fila.forEach((ch, c) => {
      const s = simbolo(ch)
      const [x, y] = [c * CASILLA, f * CASILLA]
      const esCosa = s?.tipo === 'entidad' || s?.tipo === 'inicio'
      ctx.fillStyle = esCosa ? suelo : (s?.color ?? '#000')
      ctx.fillRect(x, y, CASILLA, CASILLA)
      if (esCosa) {
        ctx.fillStyle = s.color
        ctx.beginPath()
        ctx.arc(x + CASILLA / 2, y + CASILLA / 2, CASILLA * 0.38, 0, Math.PI * 2)
        ctx.fill()
      }
      if (esCosa || !s) {
        ctx.fillStyle = esCosa ? '#0f172a' : '#94a3b8'
        ctx.font = '700 13px ui-monospace, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(ch, x + CASILLA / 2, y + CASILLA / 2 + 1)
      }
    }),
  )
  // Líneas de la rejilla
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)'
  ctx.beginPath()
  for (let c = 0; c <= columnas; c++) ctx.moveTo(c * CASILLA + 0.5, 0), ctx.lineTo(c * CASILLA + 0.5, filas * CASILLA)
  for (let f = 0; f <= filas; f++) ctx.moveTo(0, f * CASILLA + 0.5), ctx.lineTo(columnas * CASILLA, f * CASILLA + 0.5)
  ctx.stroke()
  // Vista previa del rectángulo
  if (arrastre?.desde) {
    const { desde, hasta } = arrastre
    ctx.strokeStyle = '#fde047'
    ctx.lineWidth = 2
    ctx.strokeRect(Math.min(desde.c, hasta.c) * CASILLA, Math.min(desde.f, hasta.f) * CASILLA, (Math.abs(desde.c - hasta.c) + 1) * CASILLA, (Math.abs(desde.f - hasta.f) + 1) * CASILLA)
    ctx.lineWidth = 1
  }
}

function dibujarPaleta() {
  const paleta = $('paleta')
  paleta.replaceChildren(
    ...estado.paleta.map((s, i) => {
      const fila = document.createElement('div')
      fila.className = `simbolo${s.ch === estado.elegido ? ' activa' : ''}`
      fila.title = i < 9 ? `Tecla ${i + 1}` : ''
      fila.innerHTML = `
        <span class="muestra" style="background:${s.color}">${s.ch === ' ' ? '␣' : s.ch.replace('<', '&lt;')}</span>
        <input type="color" value="${aHex(s.color)}" />
        <input value="${s.nombre}" style="padding:1px 4px; min-width:0" />
        <select>${Object.entries(TIPOS).map(([v, t]) => `<option value="${v}" ${v === s.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select>`
      const [, color, nombre, tipo] = fila.children
      fila.onclick = (ev) => ev.target === fila || ev.target.classList.contains('muestra') ? elegir(s.ch) : null
      color.oninput = () => ((s.color = color.value), cambio(), (fila.firstElementChild.style.background = s.color))
      nombre.onchange = () => ((s.nombre = nombre.value || s.ch), cambio())
      tipo.onchange = () => ((s.tipo = tipo.value), cambio())
      return fila
    }),
  )
}

/** Convierte un color CSS a #rrggbb para el selector de color. */
function aHex(color) {
  if (color.startsWith('#') && color.length === 7) return color
  ctx.fillStyle = color
  return ctx.fillStyle
}

function elegir(ch) {
  estado.elegido = ch
  dibujarPaleta()
}

function elegirHerramienta(nombre) {
  estado.herramienta = nombre
  for (const b of document.querySelectorAll('[data-herramienta]')) b.classList.toggle('activa', b.dataset.herramienta === nombre)
}

function cambio() {
  dibujarRejilla()
  $('codigo').value = generarCodigo()
  $('columnas').value = estado.celdas[0].length
  $('filas').value = estado.celdas.length
  $('info').textContent = `${estado.celdas[0].length} × ${estado.celdas.length} casillas`
  guardar()
}

const casillaDe = (ev) => {
  const r = canvas.getBoundingClientRect()
  return { c: Math.floor((ev.clientX - r.left) / CASILLA), f: Math.floor((ev.clientY - r.top) / CASILLA) }
}

canvas.addEventListener('contextmenu', (ev) => ev.preventDefault())
canvas.addEventListener('pointerdown', (ev) => {
  canvas.setPointerCapture(ev.pointerId)
  const { c, f } = casillaDe(ev)
  const ch = ev.button === 2 ? fondo() : estado.elegido
  if (estado.herramienta === 'cuentagotas' || ev.altKey) return elegir(estado.celdas[f]?.[c] ?? estado.elegido)
  recordar()
  if (estado.herramienta === 'relleno') rellenar(c, f, ch)
  else if (estado.herramienta === 'rectangulo') arrastre = { desde: { c, f }, hasta: { c, f }, ch }
  else (pintar(c, f, ch), (arrastre = { lapiz: true, ch }))
  cambio()
})
canvas.addEventListener('pointermove', (ev) => {
  if (!arrastre) return
  const { c, f } = casillaDe(ev)
  if (arrastre.lapiz) pintar(c, f, arrastre.ch)
  else arrastre.hasta = { c, f }
  dibujarRejilla()
})
canvas.addEventListener('pointerup', () => {
  if (arrastre && !arrastre.lapiz) rectangulo(arrastre.desde, arrastre.hasta, arrastre.ch)
  arrastre = null
  cambio()
})

document.querySelectorAll('[data-herramienta]').forEach((b) => (b.onclick = () => elegirHerramienta(b.dataset.herramienta)))
$('columnas').onchange = () => redimensionar(Math.max(2, Math.min(80, +$('columnas').value)), estado.celdas.length)
$('filas').onchange = () => redimensionar(estado.celdas[0].length, Math.max(2, Math.min(60, +$('filas').value)))
$('bordes').onclick = () => (recordar(), (estado.celdas = conBordes(estado.celdas)), cambio())
$('vaciar').onclick = () => (recordar(), (estado.celdas = vacias(estado.celdas[0].length, estado.celdas.length, fondo())), cambio())
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar'), 1200)
}
$('importar').onclick = () => importar($('codigo').value)
$('anadir').onclick = () => {
  const ch = $('nuevo-caracter').value
  if (!ch || simbolo(ch)) return
  estado.paleta.push(nuevoSimbolo(ch))
  $('nuevo-caracter').value = ''
  elegir(ch)
  cambio()
}
const abrirPrueba = () => probar({ ...estado, suelo: simbolo(fondo())?.color ?? '#000' })
$('probar').onclick = abrirPrueba

const ATAJOS = { KeyB: 'lapiz', KeyR: 'rectangulo', KeyG: 'relleno', KeyI: 'cuentagotas' }
addEventListener('keydown', (ev) => {
  if (pruebaAbierta()) return ev.code === 'Escape' && cerrarPrueba()
  if (ev.target.matches('input, textarea, select')) return
  const ctrl = ev.ctrlKey || ev.metaKey
  if (ctrl && ev.code === 'KeyZ' && !ev.shiftKey && deshacer.length) {
    rehacer.push(copiaCeldas())
    estado.celdas = deshacer.pop()
    return ev.preventDefault(), cambio()
  }
  if (ctrl && (ev.code === 'KeyY' || (ev.code === 'KeyZ' && ev.shiftKey)) && rehacer.length) {
    deshacer.push(copiaCeldas())
    estado.celdas = rehacer.pop()
    return ev.preventDefault(), cambio()
  }
  if (ctrl) return
  if (ATAJOS[ev.code]) elegirHerramienta(ATAJOS[ev.code])
  if (ev.code === 'KeyP') abrirPrueba()
  const n = Number(ev.key)
  if (n >= 1 && n <= 9 && estado.paleta[n - 1]) elegir(estado.paleta[n - 1].ch)
})

elegirHerramienta('lapiz')
dibujarPaleta()
cambio()
