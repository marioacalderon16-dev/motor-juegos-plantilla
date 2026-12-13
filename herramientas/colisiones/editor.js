/**
 * juegos/colisiones/editor.js — cajas de choque, de cuerpo y de golpe sobre un sprite
 *
 * Trabaja con los sprites del editor de sprites (pintarSprite) y se prueba en el motor con
 * las mismas funciones que se exportan (cajasDe, tocan). Se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { pintarSprite } from '../sprites/pintar-sprite.js'
import { cajasDe, tocan, dibujarCajas } from './colisiones.js'
import fuenteColisiones from './colisiones.js?raw'
import { caballero as muestra } from './muestra.js'

const GUARDADO = 'editor-colisiones'
const MARGEN = 10 // píxeles de sprite alrededor: los golpes suelen salirse del dibujo
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))

const TIPOS = {
  choque: { nombre: 'Choque (con el mapa)', color: '#4ade80', unica: true },
  cuerpo: { nombre: 'Cuerpo (recibe golpes)', color: '#38bdf8' },
  golpe: { nombre: 'Golpe (hace daño)', color: '#f87171' },
}

const spriteDelEditor = () => JSON.parse(localStorage.getItem('editor-sprites') ?? 'null')

// ─── Estado ──────────────────────────────────────────────────────────────

const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null')
let origen = guardado?.origen === 'editor' && spriteDelEditor() ? 'editor' : 'muestra'
let sprite = origen === 'editor' ? spriteDelEditor() : muestra()
let cajas = guardado?.cajas ?? {
  fps: sprite.fps,
  choque: { x: -4, y: -6, ancho: 8, alto: 14 },
  fotogramas: [
    { cuerpo: [{ x: -5, y: -7, ancho: 10, alto: 14 }], golpe: [] },
    { cuerpo: [{ x: -5, y: -7, ancho: 10, alto: 14 }], golpe: [] },
    { cuerpo: [{ x: -5, y: -7, ancho: 10, alto: 14 }], golpe: [{ x: 3, y: -1, ancho: 6, alto: 3 }] },
  ],
}
let tipo = 'golpe'
let actual = 0
let elegida = null // { tipo, i }
const historial = []

const fotograma = () => cajas.fotogramas[actual]
const lista = (t) => (TIPOS[t].unica ? (cajas.choque ? [cajas.choque] : []) : fotograma()[t])
const caja = (s) => s && lista(s.tipo)[s.i ?? 0]

// Las cajas siguen al sprite: un fotograma de cajas por fotograma de dibujo
function ajustarFotogramas() {
  const n = sprite.fotogramas.length
  while (cajas.fotogramas.length < n) cajas.fotogramas.push(copia(cajas.fotogramas.at(-1) ?? { cuerpo: [], golpe: [] }))
  cajas.fotogramas.length = n
  actual = Math.min(actual, n - 1)
}

const recordar = () => {
  historial.push(JSON.stringify(cajas))
  if (historial.length > 100) historial.shift()
}
function deshacer() {
  const previo = historial.pop()
  if (!previo) return
  cajas = JSON.parse(previo)
  ajustarFotogramas()
  elegida = null
  cambio()
}

function cambio() {
  localStorage.setItem(GUARDADO, JSON.stringify({ origen, cajas }))
  $('codigo').value = codigo()
  $('fps').value = cajas.fps
  dibujar()
  dibujarFotogramas()
  const c = caja(elegida)
  $('caja-elegida').textContent = c ? `${elegida.tipo}: x ${c.x}, y ${c.y}, ${c.ancho}×${c.alto}` : ''
}

// ─── Lienzo de edición ───────────────────────────────────────────────────

const lienzo = $('lienzo')
const ctx = lienzo.getContext('2d')
let zoom = 1

// De píxel de sprite (medido desde el centro) a píxel de pantalla, y al revés
const aPantalla = (x) => (MARGEN + x) * zoom
const ancla = () => ({ x: sprite.ancho / 2, y: sprite.alto / 2 })
const deEvento = (e) => {
  const r = lienzo.getBoundingClientRect()
  return { x: (e.clientX - r.left) / zoom - MARGEN - ancla().x, y: (e.clientY - r.top) / zoom - MARGEN - ancla().y }
}

function medir() {
  const zona = $('zona').getBoundingClientRect()
  const [w, h] = [sprite.ancho + MARGEN * 2, sprite.alto + MARGEN * 2]
  zoom = Math.max(4, Math.floor(Math.min((zona.width - 10) / w, (zona.height - 10) / h)))
  lienzo.width = w * zoom
  lienzo.height = h * zoom
}

function dibujarCaja(c, t, resaltada, tenue) {
  const { x, y } = ancla()
  const [px, py, w, h] = [aPantalla(x + c.x), aPantalla(y + c.y), c.ancho * zoom, c.alto * zoom]
  ctx.globalAlpha = tenue ? 0.25 : 1
  ctx.fillStyle = TIPOS[t].color + '33'
  ctx.fillRect(px, py, w, h)
  ctx.strokeStyle = TIPOS[t].color
  ctx.lineWidth = resaltada ? 3 : 1.5
  ctx.strokeRect(px, py, w, h)
  if (resaltada) {
    ctx.fillStyle = TIPOS[t].color
    for (const [ex, ey] of esquinas(c)) ctx.fillRect(aPantalla(x + ex) - 5, aPantalla(y + ey) - 5, 10, 10)
  }
  ctx.globalAlpha = 1
}
const esquinas = (c) => [
  [c.x, c.y],
  [c.x + c.ancho, c.y],
  [c.x, c.y + c.alto],
  [c.x + c.ancho, c.y + c.alto],
]

function dibujar() {
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#0b1120'
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  // Zona del sprite y rejilla de píxeles
  ctx.fillStyle = '#111827'
  ctx.fillRect(aPantalla(0), aPantalla(0), sprite.ancho * zoom, sprite.alto * zoom)
  const filas = sprite.fotogramas[actual]
  filas.forEach((fila, py) =>
    [...fila].forEach((ch, px) => {
      if (!sprite.paleta[ch]) return
      ctx.fillStyle = sprite.paleta[ch]
      ctx.fillRect(aPantalla(px), aPantalla(py), zoom, zoom)
    }),
  )
  ctx.strokeStyle = '#ffffff0d'
  ctx.lineWidth = 1
  for (let i = 0; i <= sprite.ancho + MARGEN * 2; i++) ctx.strokeRect(i * zoom + 0.5, 0, 0, lienzo.height)
  for (let i = 0; i <= sprite.alto + MARGEN * 2; i++) ctx.strokeRect(0, i * zoom + 0.5, lienzo.width, 0)
  // Cruz en el centro: el punto (x, y) de la entidad
  const { x, y } = ancla()
  ctx.strokeStyle = '#fde04780'
  ctx.beginPath()
  ctx.moveTo(aPantalla(x) - 8, aPantalla(y))
  ctx.lineTo(aPantalla(x) + 8, aPantalla(y))
  ctx.moveTo(aPantalla(x), aPantalla(y) - 8)
  ctx.lineTo(aPantalla(x), aPantalla(y) + 8)
  ctx.stroke()
  // Cajas del fotograma anterior, tenues, como guía
  const anterior = cajas.fotogramas[actual - 1]
  if (anterior) for (const t of ['cuerpo', 'golpe']) for (const c of anterior[t]) dibujarCaja(c, t, false, true)
  for (const t of Object.keys(TIPOS)) lista(t).forEach((c, i) => dibujarCaja(c, t, elegida?.tipo === t && (elegida.i ?? 0) === i, false))
}

// Qué hay bajo el puntero: una esquina de la elegida, o la caja más alta que lo contiene
function tocado(p) {
  const c = caja(elegida)
  const cerca = 6 / zoom
  if (c) {
    const e = esquinas(c).findIndex(([ex, ey]) => Math.abs(ex - p.x) < cerca && Math.abs(ey - p.y) < cerca)
    if (e >= 0) return { ...elegida, esquina: e }
  }
  for (const t of ['golpe', 'cuerpo', 'choque']) {
    const l = lista(t)
    for (let i = l.length - 1; i >= 0; i--) {
      const b = l[i]
      if (p.x >= b.x && p.x <= b.x + b.ancho && p.y >= b.y && p.y <= b.y + b.alto) return { tipo: t, i }
    }
  }
  return null
}

let arrastre = null
lienzo.onpointerdown = (e) => {
  if (e.button === 2) return
  const p = deEvento(e)
  const t = tocado(p)
  recordar()
  lienzo.setPointerCapture(e.pointerId)
  if (t?.esquina !== undefined) {
    const c = caja(t)
    const [fx, fy] = esquinas(c)[3 - t.esquina] // la esquina opuesta queda fija
    arrastre = { modo: 'tamano', fijo: { x: fx, y: fy } }
  } else if (t) {
    elegida = { tipo: t.tipo, i: t.i }
    const c = caja(elegida)
    arrastre = { modo: 'mover', dx: c.x - Math.round(p.x), dy: c.y - Math.round(p.y) }
  } else {
    const nueva = { x: Math.round(p.x), y: Math.round(p.y), ancho: 1, alto: 1 }
    if (TIPOS[tipo].unica) (cajas.choque = nueva), (elegida = { tipo, i: 0 })
    else fotograma()[tipo].push(nueva), (elegida = { tipo, i: fotograma()[tipo].length - 1 })
    arrastre = { modo: 'tamano', fijo: { x: nueva.x, y: nueva.y } }
  }
  cambio()
}
lienzo.onpointermove = (e) => {
  const p = deEvento(e)
  const c = caja(elegida)
  if (!arrastre || !c) {
    const t = tocado(p)
    lienzo.style.cursor = t?.esquina !== undefined ? 'nwse-resize' : t ? 'move' : 'crosshair'
    return
  }
  const [x, y] = [Math.round(p.x), Math.round(p.y)]
  if (arrastre.modo === 'mover') Object.assign(c, { x: x + arrastre.dx, y: y + arrastre.dy })
  else {
    const f = arrastre.fijo
    Object.assign(c, { x: Math.min(f.x, x), y: Math.min(f.y, y), ancho: Math.max(1, Math.abs(x - f.x)), alto: Math.max(1, Math.abs(y - f.y)) })
  }
  cambio()
}
lienzo.onpointerup = () => (arrastre = null)
lienzo.oncontextmenu = (e) => {
  e.preventDefault()
  const t = tocado(deEvento(e))
  if (t) (elegida = { tipo: t.tipo, i: t.i }), borrar()
}

function borrar() {
  if (!caja(elegida)) return
  recordar()
  if (TIPOS[elegida.tipo].unica) cajas.choque = null
  else fotograma()[elegida.tipo].splice(elegida.i, 1)
  elegida = null
  cambio()
}

function irA(i) {
  actual = (i + sprite.fotogramas.length) % sprite.fotogramas.length
  elegida = null
  cambio()
}

addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea')) return
  if (e.key === 'Delete' || e.key === 'Backspace') e.preventDefault(), borrar()
  else if (e.key === 'ArrowLeft') irA(actual - 1)
  else if (e.key === 'ArrowRight') irA(actual + 1)
  else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') e.preventDefault(), deshacer()
})

// ─── Paneles ─────────────────────────────────────────────────────────────

$('tipos').innerHTML = Object.entries(TIPOS)
  .map(([t, { nombre, color }]) => `<button class="tipo" data-t="${t}"><i style="background: ${color}"></i>${nombre}</button>`)
  .join('')
$('tipos').onclick = (e) => {
  const b = e.target.closest('[data-t]')
  if (!b) return
  tipo = b.dataset.t
  for (const x of $('tipos').children) x.classList.toggle('activa', x === b)
}
$('tipos').querySelector(`[data-t="${tipo}"]`).classList.add('activa')

function dibujarFotogramas() {
  $('fotogramas').innerHTML = sprite.fotogramas.map((_, i) => `<canvas class="fotograma ${i === actual ? 'activa' : ''}" data-i="${i}" width="${sprite.ancho}" height="${sprite.alto}"></canvas>`).join('')
  for (const c of $('fotogramas').children) {
    const cc = c.getContext('2d')
    sprite.fotogramas[c.dataset.i].forEach((fila, y) =>
      [...fila].forEach((ch, x) => {
        if (!sprite.paleta[ch]) return
        cc.fillStyle = sprite.paleta[ch]
        cc.fillRect(x, y, 1, 1)
      }),
    )
  }
}
$('fotogramas').onclick = (e) => e.target.dataset.i && irA(+e.target.dataset.i)

$('del-anterior').onclick = () => {
  if (actual === 0) return
  recordar()
  const { cuerpo, golpe } = copia(cajas.fotogramas[actual - 1])
  Object.assign(fotograma(), { cuerpo, golpe })
  cambio()
}
$('a-todos').onclick = () => {
  recordar()
  cajas.fotogramas = cajas.fotogramas.map(() => copia(fotograma()))
  cambio()
}
$('limpiar').onclick = () => {
  recordar()
  Object.assign(fotograma(), { cuerpo: [], golpe: [] })
  elegida = null
  cambio()
}

function usarSprite(nuevoOrigen) {
  const s = nuevoOrigen === 'editor' ? spriteDelEditor() : muestra()
  if (!s) {
    $('sprite-editor').textContent = 'No hay sprite guardado'
    return setTimeout(() => ($('sprite-editor').textContent = 'Del editor'), 1500)
  }
  origen = nuevoOrigen
  sprite = s
  vistaSprite = null
  $('sprite-muestra').classList.toggle('activa', origen === 'muestra')
  $('sprite-editor').classList.toggle('activa', origen === 'editor')
  ajustarFotogramas()
  elegida = null
  medir()
  cambio()
}
$('sprite-muestra').onclick = () => usarSprite('muestra')
$('sprite-editor').onclick = () => usarSprite('editor')
$('fps').oninput = (e) => {
  cajas.fps = Math.max(1, Math.min(30, +e.target.value || 1))
  localStorage.setItem(GUARDADO, JSON.stringify({ origen, cajas }))
  $('codigo').value = codigo()
}

// ─── Código ──────────────────────────────────────────────────────────────

function codigo() {
  const fotogramas = cajas.fotogramas.map((f) => '    ' + JSON.stringify(f)).join(',\n')
  return `export const CAJAS = {
  fps: ${cajas.fps},
  choque: ${JSON.stringify(cajas.choque)},
  fotogramas: [
${fotogramas}
  ],
}

// Uso (escala = la de pintarSprite):
//   entidad:  caja: choqueDe(CAJAS, 2)   (la caja del motor va centrada en pos)
//   ¿le da?   cajasDe(CAJAS, 'golpe', { x, y, t, escala: 2, voltear })
//               .some((g) => cajasDe(CAJAS_ENEMIGO, 'cuerpo', { ...enemigo }).some((c) => tocan(g, c)))

// ─── colisiones.js ───
${fuenteColisiones}`
}

$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  const texto = $('codigo').value
  try {
    // El bloque exportado es JS (claves sin comillas y comas finales): se pasa a JSON
    const bloque = texto.match(/CAJAS\s*=\s*(\{[\s\S]*?\n\})/)?.[1] ?? texto
    const leido = JSON.parse(bloque.replace(/(\w+):/g, '"$1":').replace(/,(\s*[}\]])/g, '$1'))
    if (!Array.isArray(leido.fotogramas)) throw 0
    recordar()
    cajas = { fps: leido.fps ?? sprite.fps, choque: leido.choque ?? null, fotogramas: leido.fotogramas.map((f) => ({ cuerpo: f.cuerpo ?? [], golpe: f.golpe ?? [] })) }
    ajustarFotogramas()
    elegida = null
    cambio()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Prueba en el motor ──────────────────────────────────────────────────

const [VA, VH, ESCALA] = [320, 200, 3]
const muneco = { x: 160, y: 120, ancho: 30, alto: 54 }
let voltear = false
let vistaSprite = null // copia propia: pintarSprite cachea por objeto
$('voltear').onclick = (e) => e.target.classList.toggle('activa', (voltear = !voltear))

const vista = $('vista')
let moviendoMuneco = false
const xEnVista = (e) => ((e.clientX - vista.getBoundingClientRect().left) / vista.getBoundingClientRect().width) * VA
vista.onpointerdown = (e) => {
  moviendoMuneco = true
  vista.setPointerCapture(e.pointerId)
  muneco.x = xEnVista(e)
}
vista.onpointermove = (e) => moviendoMuneco && (muneco.x = xEnVista(e))
vista.onpointerup = () => (moviendoMuneco = false)

crearMotor({
  canvas: '#vista',
  ancho: VA,
  alto: VH,
  fondo: '#0b1120',
  teclaPausa: null,
  inicial: 'prueba',
  escenas: {
    prueba(m) {
      m.sinPausa()
      let t = 0
      m.cadaFotograma((dt) => (t += dt))
      m.dibujar(() => {
        const l = m.lienzo
        vistaSprite ??= copia(sprite)
        const heroe = { x: 120, y: 120, t, escala: ESCALA, voltear }
        const golpes = cajasDe(cajas, 'golpe', heroe)
        const cuerpo = { x: muneco.x - muneco.ancho / 2, y: muneco.y - muneco.alto / 2, ancho: muneco.ancho, alto: muneco.alto }
        const leDa = golpes.some((g) => tocan(g, cuerpo))
        l.rect(0, 150, VA, 50, '#111827')
        l.rect(cuerpo.x, cuerpo.y, cuerpo.ancho, cuerpo.alto, leDa ? '#fde047' : '#475569')
        l.circulo(muneco.x, cuerpo.y - 10, 10, leDa ? '#fde047' : '#475569')
        pintarSprite(l, vistaSprite, heroe.x, heroe.y, { t, escala: ESCALA, voltear })
        dibujarCajas(l, cajasDe(cajas, 'cuerpo', heroe), TIPOS.cuerpo.color)
        dibujarCajas(l, golpes, TIPOS.golpe.color)
        if (cajas.choque) {
          const c = cajas.choque
          dibujarCajas(l, [{ x: heroe.x + (voltear ? -(c.x + c.ancho) : c.x) * ESCALA, y: heroe.y + c.y * ESCALA, ancho: c.ancho * ESCALA, alto: c.alto * ESCALA }], TIPOS.choque.color)
        }
      })
    },
  },
})

$(`sprite-${origen}`).classList.add('activa')
ajustarFotogramas()
medir()
addEventListener('resize', () => (medir(), dibujar()))
cambio()
