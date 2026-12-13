/**
 * juegos/musica/editor.js — compositor de música por pasos (rollo de piano)
 *
 * Suena con el audio del plugin «sonido» y el mismo tocarMusica que se exporta.
 * Se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { sonido } from '@motor/plugins'
import { tocarMusica, tocarNota } from './musica.js'
import fuente from './musica.js?raw'

const GUARDADO = 'compositor-musica'
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))
const [ANCHO_PASO, ALTO_FILA, MARGEN] = [22, 14, 44]
const NOMBRES = ['do', 'do#', 're', 're#', 'mi', 'fa', 'fa#', 'sol', 'sol#', 'la', 'la#', 'si']
const BATERIA = ['bombo', 'caja', 'charles']
const ESCALAS = { mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10], penta: [0, 2, 4, 7, 9] }

const n = (paso, nota, largo = 1) => ({ paso, nota, largo })
const EJEMPLO = {
  bpm: 120,
  pasos: 32,
  pistas: [
    { nombre: 'Melodía', instrumento: 'square', volumen: 0.15, grave: 60, notas: [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 76, 2], [8, 77, 4], [12, 74, 4], [16, 72, 2], [18, 76, 2], [20, 79, 2], [22, 84, 2], [24, 83, 4], [28, 79, 4]].map((a) => n(...a)) },
    { nombre: 'Acompañamiento', instrumento: 'triangle', volumen: 0.12, grave: 48, notas: [0, 8, 16, 24].flatMap((p, i) => [64, 67].map((x) => n(p, x + [0, 1, 0, 2][i], 6))) },
    { nombre: 'Bajo', instrumento: 'triangle', volumen: 0.3, grave: 36, notas: [[0, 48], [4, 48], [8, 53], [12, 55], [16, 48], [20, 45], [24, 53], [28, 55]].map(([p, x]) => n(p, x, 3)) },
    { nombre: 'Batería', instrumento: 'bateria', volumen: 0.35, notas: [...[0, 8, 16, 24].map((p) => n(p, 0)), ...[4, 12, 20, 28].map((p) => n(p, 1)), ...Array.from({ length: 16 }, (_, i) => n(i * 2, 2))] },
  ],
}

let cancion = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null') ?? copia(EJEMPLO)
let elegida = 0
let parar = null
let cabezal = -1
const pista = () => cancion.pistas[elegida]
const esBateria = () => pista().instrumento === 'bateria'
const filas = () => (esBateria() ? 3 : 25)
// Fila (desde arriba) → nota
const notaDe = (f) => (esBateria() ? 2 - f : pista().grave + 24 - f)
const filaDe = (nota) => (esBateria() ? 2 - nota : pista().grave + 24 - nota)

// Audio del plugin sonido (motor sin escena visible)
const motor = crearMotor({ canvas: document.createElement('canvas'), ancho: 1, alto: 1, plugins: [sonido({ teclaSilencio: null })], escenas: { nada() {} }, inicial: 'nada' })
const audio = motor.audio

function guardar() {
  localStorage.setItem(GUARDADO, JSON.stringify(cancion))
  $('codigo').value = codigo()
}

// ─── Panel ───────────────────────────────────────────────────────────────

function dibujarPistas() {
  $('pistas').innerHTML = cancion.pistas
    .map((p, i) => `<div data-i="${i}" class="${i === elegida ? 'elegida' : ''}">${p.nombre} <span><button data-mudo="${i}" class="${p.mudo ? 'activa' : ''}" title="Silenciar">M</button> ${p.notas.length}</span></div>`)
    .join('')
}
$('pistas').onclick = (ev) => {
  const mudo = ev.target.dataset.mudo
  if (mudo !== undefined) {
    cancion.pistas[mudo].mudo = !cancion.pistas[mudo].mudo
    guardar()
    return dibujarPistas()
  }
  const fila = ev.target.closest('[data-i]')
  if (fila) elegir(+fila.dataset.i)
}
function elegir(i) {
  elegida = i
  $('instrumento').disabled = $('escala').disabled = esBateria()
  if (!esBateria()) $('instrumento').value = pista().instrumento
  $('volumen').value = pista().volumen
  dibujarPistas()
  dibujar()
}
$('instrumento').onchange = (ev) => ((pista().instrumento = ev.target.value), guardar())
$('volumen').oninput = (ev) => ((pista().volumen = +ev.target.value), guardar())
$('escala').onchange = dibujar
$('bpm').onchange = (ev) => {
  cancion.bpm = Math.max(40, Math.min(240, +ev.target.value || 120))
  guardar()
  if (parar) tocar(), tocar()
}
$('pasos').onchange = (ev) => {
  cancion.pasos = +ev.target.value
  for (const p of cancion.pistas) p.notas = p.notas.filter((x) => x.paso < cancion.pasos)
  guardar()
  dibujarPistas()
  dibujar()
  if (parar) tocar(), tocar()
}
$('limpiar').onclick = () => {
  pista().notas = []
  guardar()
  dibujarPistas()
  dibujar()
}

function tocar() {
  if (parar) {
    parar()
    parar = null
    cabezal = -1
    $('tocar').textContent = '▶ Tocar'
    $('tocar').classList.remove('activa')
    return dibujar()
  }
  audio?.contexto.resume()
  parar = tocarMusica(audio, cancion, { alPaso: (p) => parar && ((cabezal = p), dibujar()) })
  $('tocar').textContent = '■ Parar'
  $('tocar').classList.add('activa')
}
$('tocar').onclick = tocar
addEventListener('keydown', (ev) => {
  if (ev.code === 'Space' && !ev.target.matches('input, textarea, select')) ev.preventDefault(), tocar()
})

// ─── Rollo de piano ─────────────────────────────────────────────────────

const lienzo = $('rejilla')
const ctx = lienzo.getContext('2d')

function dibujar() {
  const [w, h] = [MARGEN + cancion.pasos * ANCHO_PASO, filas() * ALTO_FILA]
  if (lienzo.width !== w || lienzo.height !== h) Object.assign(lienzo, { width: w, height: h })
  const escala = ESCALAS[$('escala').value]
  for (let f = 0; f < filas(); f++) {
    const nota = notaDe(f)
    const negra = !esBateria() && [1, 3, 6, 8, 10].includes(nota % 12)
    const fuera = escala && !esBateria() && !escala.includes(((nota % 12) + 12) % 12)
    ctx.fillStyle = fuera ? '#050914' : negra ? '#0d1424' : '#111a2e'
    ctx.fillRect(0, f * ALTO_FILA, w, ALTO_FILA)
    ctx.fillStyle = nota % 12 === 0 || esBateria() ? '#94a3b8' : '#475569'
    ctx.font = '10px system-ui'
    ctx.fillText(esBateria() ? BATERIA[nota] : NOMBRES[nota % 12] + (Math.floor(nota / 12) - 1), 4, f * ALTO_FILA + 11)
  }
  for (let p = 0; p <= cancion.pasos; p++) {
    ctx.fillStyle = p % 16 === 0 ? '#64748b' : p % 4 === 0 ? '#334155' : '#1a2338'
    ctx.fillRect(MARGEN + p * ANCHO_PASO, 0, 1, h)
  }
  if (cabezal >= 0) {
    ctx.fillStyle = '#fde04722'
    ctx.fillRect(MARGEN + cabezal * ANCHO_PASO, 0, ANCHO_PASO, h)
  }
  // Notas de las otras pistas, tenues, como guía
  if (!esBateria())
    for (const [i, otra] of cancion.pistas.entries())
      if (i !== elegida && otra.instrumento !== 'bateria')
        for (const x of otra.notas) {
          const f = filaDe(x.nota)
          if (f < 0 || f >= filas()) continue
          ctx.fillStyle = '#ffffff10'
          ctx.fillRect(MARGEN + x.paso * ANCHO_PASO + 1, f * ALTO_FILA + 1, x.largo * ANCHO_PASO - 2, ALTO_FILA - 2)
        }
  for (const x of pista().notas) {
    const f = filaDe(x.nota)
    const suena = cabezal >= x.paso && cabezal < x.paso + (x.largo ?? 1)
    ctx.fillStyle = suena ? '#fef08a' : '#f59e0b'
    ctx.fillRect(MARGEN + x.paso * ANCHO_PASO + 1, f * ALTO_FILA + 1, (x.largo ?? 1) * ANCHO_PASO - 2, ALTO_FILA - 2)
  }
}

const celda = (ev) => {
  const r = lienzo.getBoundingClientRect()
  return { paso: Math.floor((ev.clientX - r.left - MARGEN) / ANCHO_PASO), fila: Math.floor((ev.clientY - r.top) / ALTO_FILA) }
}
const notaEn = ({ paso, fila }) => pista().notas.find((x) => filaDe(x.nota) === fila && paso >= x.paso && paso < x.paso + (x.largo ?? 1))
let arrastre = null

lienzo.oncontextmenu = (ev) => ev.preventDefault()
lienzo.onpointerdown = (ev) => {
  const c = celda(ev)
  if (c.paso < 0 || c.paso >= cancion.pasos || c.fila < 0 || c.fila >= filas()) return
  const hay = notaEn(c)
  if (hay || ev.button === 2) {
    if (hay) pista().notas.splice(pista().notas.indexOf(hay), 1)
  } else {
    const nueva = { paso: c.paso, nota: notaDe(c.fila), largo: 1 }
    pista().notas.push(nueva)
    arrastre = nueva
    lienzo.setPointerCapture(ev.pointerId)
    if (audio) tocarNota(audio, pista().instrumento, nueva.nota, audio.contexto.currentTime, 0.2, pista().volumen)
  }
  guardar()
  dibujarPistas()
  dibujar()
}
lienzo.onpointermove = (ev) => {
  if (!arrastre) return
  const largo = Math.max(1, Math.min(cancion.pasos - arrastre.paso, celda(ev).paso - arrastre.paso + 1))
  if (esBateria() || largo === arrastre.largo) return
  arrastre.largo = largo
  dibujar()
}
lienzo.onpointerup = () => {
  if (arrastre) guardar()
  arrastre = null
}

// ─── Código ──────────────────────────────────────────────────────────────

function codigo() {
  const pistas = cancion.pistas.map((p) => '    ' + JSON.stringify(p)).join(',\n')
  return `export const CANCION = {
  "bpm": ${cancion.bpm},
  "pasos": ${cancion.pasos},
  "pistas": [
${pistas}
  ]
}

// Uso, con el plugin sonido: const parar = tocarMusica(m.audio, CANCION)

// ─── musica.js ───
${fuente}`
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
function cargar(nueva) {
  if (parar) tocar()
  cancion = nueva
  $('bpm').value = cancion.bpm
  $('pasos').value = cancion.pasos
  guardar()
  elegir(Math.min(elegida, cancion.pistas.length - 1))
}
$('importar').onclick = () => {
  try {
    const leida = JSON.parse($('codigo').value.match(/CANCION\s*=\s*(\{[\s\S]*?\n\})/)?.[1] ?? $('codigo').value)
    if (!leida.bpm || !Array.isArray(leida.pistas)) throw 0
    cargar(leida)
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}
$('ejemplo').onclick = () => cargar(copia(EJEMPLO))

cargar(cancion)
