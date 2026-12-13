/**
 * juegos/particulas/editor.js — editor de efectos de partículas
 *
 * La vista usa el mismo crearEmisor que se exporta en el código, así que lo que ves es
 * lo que tendrás en el juego. Los efectos guardados se quedan en el navegador.
 */

import { crearMotor } from '@motor'
import { crearEmisor } from './particulas.js'
import fuenteEmisor from './particulas.js?raw'

const GUARDADO = 'editor-particulas'
const ANCHO = 480
const ALTO = 320
const $ = (id) => document.getElementById(id)

// ─── Recetas ─────────────────────────────────────────────────────────────

const base = { ritmo: 60, rafaga: 40, vida: [0.6, 1.2], velocidad: [40, 90], angulo: -90, apertura: 30, gravedad: 0, viento: 0, friccion: 0, area: 4, tam: [6, 1], color: ['#ffffff', '#ffffff'], opacidad: [1, 0], forma: 'circulo', mezcla: 'normal', max: 500 }

const RECETAS = {
  fuego: { ...base, ritmo: 120, vida: [0.4, 0.9], velocidad: [30, 80], apertura: 25, gravedad: -60, area: 8, tam: [12, 2], color: ['#fde047', '#dc2626'], mezcla: 'suma' },
  humo: { ...base, ritmo: 25, vida: [1.5, 3], velocidad: [15, 35], apertura: 30, gravedad: -10, viento: 12, area: 6, tam: [8, 34], color: ['#94a3b8', '#334155'], opacidad: [0.5, 0] },
  chispas: { ...base, ritmo: 40, rafaga: 30, vida: [0.3, 0.8], velocidad: [120, 260], apertura: 70, gravedad: 400, friccion: 1, area: 0, tam: [3, 1], color: ['#fef08a', '#f97316'], forma: 'chispa', mezcla: 'suma' },
  explosion: { ...base, ritmo: 0, rafaga: 80, vida: [0.3, 0.9], velocidad: [60, 280], apertura: 360, friccion: 4, area: 2, tam: [10, 2], color: ['#fef9c3', '#b91c1c'], mezcla: 'suma' },
  lluvia: { ...base, ritmo: 200, vida: [1, 1.4], velocidad: [380, 460], angulo: 100, apertura: 4, area: 260, tam: [2, 2], color: ['#93c5fd', '#60a5fa'], opacidad: [0.7, 0.5], forma: 'chispa' },
  nieve: { ...base, ritmo: 40, vida: [4, 6], velocidad: [20, 40], angulo: 90, apertura: 40, viento: 6, area: 260, tam: [3, 3], color: ['#ffffff', '#e0f2fe'], opacidad: [1, 0.8] },
  magia: { ...base, ritmo: 70, vida: [0.8, 1.6], velocidad: [10, 40], apertura: 360, gravedad: -30, area: 18, tam: [4, 0], color: ['#c4b5fd', '#22d3ee'], forma: 'cuadrado', mezcla: 'suma' },
  polvo: { ...base, ritmo: 0, rafaga: 14, vida: [0.4, 0.8], velocidad: [20, 60], angulo: -90, apertura: 160, gravedad: 60, friccion: 3, area: 6, tam: [5, 9], color: ['#d6d3d1', '#a8a29e'], opacidad: [0.6, 0] },
  sangre: { ...base, ritmo: 0, rafaga: 25, vida: [0.4, 0.9], velocidad: [60, 180], apertura: 90, gravedad: 500, area: 2, tam: [4, 2], color: ['#ef4444', '#7f1d1d'], opacidad: [1, 1], forma: 'cuadrado' },
}

// Cada control: [clave, índice (rango) o null, mínimo, máximo, paso, etiqueta]
const CONTROLES = [
  ['ritmo', null, 0, 400, 1, 'Ritmo (/s)'],
  ['rafaga', null, 1, 200, 1, 'Ráfaga'],
  ['vida', 0, 0.05, 6, 0.05, 'Vida mín.'],
  ['vida', 1, 0.05, 6, 0.05, 'Vida máx.'],
  ['velocidad', 0, 0, 600, 1, 'Velocidad mín.'],
  ['velocidad', 1, 0, 600, 1, 'Velocidad máx.'],
  ['angulo', null, -180, 180, 1, 'Ángulo'],
  ['apertura', null, 0, 360, 1, 'Apertura'],
  ['gravedad', null, -600, 800, 5, 'Gravedad'],
  ['viento', null, -300, 300, 1, 'Viento'],
  ['friccion', null, 0, 10, 0.1, 'Fricción'],
  ['area', null, 0, 260, 1, 'Área'],
  ['tam', 0, 0, 60, 0.5, 'Tamaño inicial'],
  ['tam', 1, 0, 60, 0.5, 'Tamaño final'],
  ['opacidad', 0, 0, 1, 0.05, 'Opacidad inicial'],
  ['opacidad', 1, 0, 1, 0.05, 'Opacidad final'],
]

// ─── Estado ──────────────────────────────────────────────────────────────

const copia = (c) => JSON.parse(JSON.stringify(c))
let actual = copia(RECETAS.fuego)
let nombreActual = 'fuego'
const mios = JSON.parse(localStorage.getItem(GUARDADO) ?? '{}')
const emisor = crearEmisor(actual, { x: ANCHO / 2, y: ALTO * 0.7 })
const FONDOS = ['#0b1120', '#e2e8f0', '#14532d']
let fondo = 0
let mover = false

function cambio() {
  emisor.config = actual = { ...actual } // objeto nuevo: el emisor recalcula sus colores
  for (const [clave, i] of CONTROLES) {
    const id = clave + (i ?? '')
    const v = i === null ? actual[clave] : actual[clave][i]
    $(id).value = v
    $('v-' + id).textContent = +v.toFixed(2)
  }
  $('forma').value = actual.forma
  $('mezcla').value = actual.mezcla
  $('color0').value = actual.color[0]
  $('color1').value = actual.color[1]
  $('codigo').value = codigo()
  if (actual.ritmo === 0) emisor.rafaga()
}

// ─── Controles ───────────────────────────────────────────────────────────

$('controles').innerHTML = CONTROLES.map(([clave, i, min, max, paso, etiqueta]) => {
  const id = clave + (i ?? '')
  return `<div class="control"><label for="${id}">${etiqueta}</label><input id="${id}" type="range" min="${min}" max="${max}" step="${paso}" /><output id="v-${id}"></output></div>`
}).join('')

for (const [clave, i] of CONTROLES) {
  $(clave + (i ?? '')).oninput = (e) => {
    const v = +e.target.value
    if (i === null) actual[clave] = v
    else (actual[clave] = [...actual[clave]]), (actual[clave][i] = v)
    cambio()
  }
}
$('forma').onchange = (e) => ((actual.forma = e.target.value), cambio())
$('mezcla').onchange = (e) => ((actual.mezcla = e.target.value), cambio())
for (const i of [0, 1])
  $('color' + i).oninput = (e) => {
    actual.color = [...actual.color]
    actual.color[i] = e.target.value
    cambio()
  }

function cargar(config, nombre) {
  actual = copia(config)
  nombreActual = nombre
  emisor.vivas.length = 0
  cambio()
}

$('recetas').innerHTML = Object.keys(RECETAS).map((n) => `<button data-n="${n}">${n}</button>`).join('')
$('recetas').onclick = (e) => e.target.dataset.n && cargar(RECETAS[e.target.dataset.n], e.target.dataset.n)

// Aleatorio y mutar recorren los mismos controles, respetando sus límites
const azar = (min, max, paso) => Math.round((min + Math.random() * (max - min)) / paso) * paso
const hexAzar = () => '#' + Array.from({ length: 3 }, () => azar(40, 255, 1).toString(16).padStart(2, '0')).join('')

function ajustar(cambiar) {
  const nuevo = copia(actual)
  for (const [clave, i, min, max, paso] of CONTROLES) {
    const v = cambiar(i === null ? nuevo[clave] : nuevo[clave][i], min, max, paso)
    if (i === null) nuevo[clave] = v
    else nuevo[clave][i] = v
  }
  for (const clave of ['vida', 'velocidad']) nuevo[clave].sort((a, b) => a - b)
  return nuevo
}

$('aleatorio').onclick = () => {
  const nuevo = ajustar((_, min, max, paso) => azar(min, max, paso))
  nuevo.ritmo = Math.random() < 0.3 ? 0 : azar(10, 200, 1)
  nuevo.area = azar(0, 30, 1)
  nuevo.vida = [azar(0.2, 1.5, 0.05), azar(1.5, 3, 0.05)]
  nuevo.color = [hexAzar(), hexAzar()]
  nuevo.forma = ['circulo', 'cuadrado', 'chispa'][azar(0, 2, 1)]
  nuevo.mezcla = Math.random() < 0.5 ? 'suma' : 'normal'
  cargar(nuevo, 'aleatorio')
}
$('mutar').onclick = () => {
  const nuevo = ajustar((v, min, max, paso) => Math.min(max, Math.max(min, Math.round((v + (Math.random() - 0.5) * (max - min) * 0.15) / paso) * paso)))
  cargar(nuevo, nombreActual)
}

$('fondo').onclick = () => (fondo = (fondo + 1) % FONDOS.length)
$('mover').onclick = (e) => e.target.classList.toggle('activa', (mover = !mover))

// ─── Mis efectos ─────────────────────────────────────────────────────────

function dibujarMios() {
  $('mios').innerHTML = Object.keys(mios)
    .map((n) => `<div class="mio"><button data-cargar="${n}">${n}</button><button data-borrar="${n}" title="Borrar">×</button></div>`)
    .join('')
}
$('mios').onclick = (e) => {
  const { cargar: c, borrar } = e.target.dataset
  if (c) cargar(mios[c], c), ($('nombre').value = c)
  if (borrar) delete mios[borrar], guardar()
}
function guardar() {
  localStorage.setItem(GUARDADO, JSON.stringify(mios))
  dibujarMios()
}
$('guardar').onclick = () => {
  const n = $('nombre').value.trim().replace(/[^\wñáéíóú]/gi, '_')
  if (!n) return $('nombre').focus()
  mios[n] = copia(actual)
  nombreActual = n
  guardar()
  cambio()
}

// ─── Código ──────────────────────────────────────────────────────────────

const constante = () => (nombreActual.replace(/[^\wñ]/gi, '_').toUpperCase() || 'EFECTO')

function codigo() {
  const n = constante()
  const uso =
    actual.ritmo === 0
      ? `//   const ${n.toLowerCase()} = crearEmisor(${n})\n//   ${n.toLowerCase()}.x = x; ${n.toLowerCase()}.y = y; ${n.toLowerCase()}.rafaga()`
      : `//   const ${n.toLowerCase()} = crearEmisor(${n}, { x, y })`
  return `export const ${n} = ${JSON.stringify(actual)}

// Uso en una escena:
${uso}
//   m.cadaPaso((dt) => ${n.toLowerCase()}.avanzar(dt))
//   m.dibujar(() => ${n.toLowerCase()}.dibujar(m.lienzo))

// ─── particulas.js ───
${fuenteEmisor}`
}

$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  const texto = $('codigo').value
  const m = texto.match(/(?:const\s+(\w+)\s*=\s*)?(\{[^\n]*"ritmo"[^\n]*\})/)
  try {
    const leido = JSON.parse(m[2])
    cargar({ ...base, ...leido }, (m[1] ?? 'importado').toLowerCase())
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Vista en el motor ───────────────────────────────────────────────────

const lienzo = $('vista')
const posicion = (e) => {
  const r = lienzo.getBoundingClientRect()
  return [((e.clientX - r.left) / r.width) * ANCHO, ((e.clientY - r.top) / r.height) * ALTO]
}
let arrastrando = false
lienzo.onpointerdown = (e) => {
  arrastrando = true
  lienzo.setPointerCapture(e.pointerId)
  ;[emisor.x, emisor.y] = posicion(e)
  emisor.rafaga()
}
lienzo.onpointermove = (e) => arrastrando && ([emisor.x, emisor.y] = posicion(e))
lienzo.onpointerup = () => (arrastrando = false)
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.target.matches?.('input, textarea, select')) return
  e.preventDefault()
  emisor.rafaga()
})

crearMotor({
  canvas: '#vista',
  ancho: ANCHO,
  alto: ALTO,
  fondo: '#000',
  teclaPausa: null,
  inicial: 'vista',
  escenas: {
    vista(m) {
      let t = 0
      m.cadaFotograma((dt) => {
        t += dt
        if (mover && !arrastrando) (emisor.x = ANCHO / 2 + Math.cos(t * 1.5) * 150), (emisor.y = ALTO / 2 + Math.sin(t * 3) * 60)
        emisor.avanzar(Math.min(dt, 0.05))
        $('cuenta').textContent = `${emisor.vivas.length} partículas`
      })
      m.dibujar(() => {
        const l = m.lienzo
        l.rect(0, 0, ANCHO, ALTO, FONDOS[fondo])
        emisor.dibujar(l)
        l.circulo(emisor.x, emisor.y, 3, fondo === 1 ? '#0f172a66' : '#ffffff55')
      })
    },
  },
})

dibujarMios()
cambio()
