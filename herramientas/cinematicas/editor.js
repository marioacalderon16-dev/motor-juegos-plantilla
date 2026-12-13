/**
 * juegos/cinematicas/editor.js — editor de cinemáticas por pasos
 *
 * La vista usa el mismo reproducirCinematica que se exporta: al elegir un paso se ve la
 * escena justo antes de él, y ▶ la reproduce con diálogos, efectos y sonidos de verdad.
 */

import { crearMotor } from '@motor'
import { dialogos, efectos, sonido } from '@motor/plugins'
import { EFECTOS } from '../../motor/plugins/sonido.js'
import { reproducirCinematica } from './cinematica.js'
import fuenteCinematica from './cinematica.js?raw'

const GUARDADO = 'editor-cinematicas'
const [ANCHO, ALTO] = [640, 360]
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))
const escapar = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Campos de cada tipo de paso: [clave, clase de campo, valor por defecto, etiqueta]
const TIPOS = {
  esperar: [['s', 'num', 1, 's']],
  decir: [['quien', 'actor', '', 'quién'], ['lineas', 'lineas', ['…'], '']],
  andar: [['actor', 'actor', '', ''], ['x', 'num', 320, 'x'], ['s', 'num', 2, 's']],
  mover: [['actor', 'actor', '', ''], ['x', 'num', 320, 'x'], ['y', 'num', 280, 'y'], ['s', 'num', 1, 's']],
  aparecer: [['actor', 'actor', '', '']],
  desaparecer: [['actor', 'actor', '', '']],
  mirar: [['actor', 'actor', '', ''], ['lado', 'lado', 1, '']],
  franjas: [['valor', 'num', 1, 'valor 0–1'], ['s', 'num', 1, 's']],
  fundido: [['valor', 'num', 1, 'negro 0–1'], ['s', 'num', 1, 's']],
  cartel: [['texto', 'texto', 'Capítulo uno', ''], ['s', 'num', 3, 's']],
  sacudir: [['fuerza', 'num', 6, 'fuerza'], ['s', 'num', 0.5, 's']],
  destello: [['color', 'color', '#ffffff', ''], ['s', 'num', 0.3, 's']],
  sonar: [['efecto', 'sonido', 'mejora', '']],
}

const EJEMPLO = {
  fondo: { cielo: ['#0b1120', '#3b2f5c'], suelo: '#1c1917', horizonte: 0.78 },
  actores: {
    ana: { nombre: 'Ana', color: '#1e3a8a', pelo: '#78350f', piel: '#f5d0a9', x: 120, y: 290, visible: true, mira: 1 },
    leo: { nombre: 'Leo', color: '#9a3412', pelo: '#111827', piel: '#c68642', x: 700, y: 290, visible: true, mira: -1 },
  },
  pasos: [
    { tipo: 'franjas', valor: 1, s: 0 },
    { tipo: 'fundido', valor: 1, s: 0 },
    { tipo: 'cartel', texto: 'La última noche', s: 3 },
    { tipo: 'fundido', valor: 0, s: 1.5 },
    { tipo: 'andar', actor: 'ana', x: 260, s: 2.5, junto: true },
    { tipo: 'andar', actor: 'leo', x: 400, s: 3 },
    { tipo: 'decir', quien: 'ana', lineas: ['Llegas tarde.', 'Pensé que ya no vendrías.'] },
    { tipo: 'decir', quien: 'leo', lineas: ['El camino estaba cortado. Tuve que rodear el bosque.'] },
    { tipo: 'esperar', s: 0.8 },
    { tipo: 'destello', color: '#e0f2fe', s: 0.35, junto: true },
    { tipo: 'sacudir', fuerza: 8, s: 0.6, junto: true },
    { tipo: 'sonar', efecto: 'explosion' },
    { tipo: 'mirar', actor: 'ana', lado: -1 },
    { tipo: 'decir', quien: 'ana', lineas: ['¿Lo has oído? Viene del puerto.'] },
    { tipo: 'andar', actor: 'leo', x: -60, s: 2.5, junto: true },
    { tipo: 'andar', actor: 'ana', x: -40, s: 2.2 },
    { tipo: 'fundido', valor: 1, s: 1.5 },
  ],
}

// ─── Estado ──────────────────────────────────────────────────────────────

let cine = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null') ?? copia(EJEMPLO)
let elegido = 0
let sonando = -1
const historial = []

function recordar() {
  historial.push(JSON.stringify(cine))
  if (historial.length > 100) historial.shift()
}
function deshacer() {
  const previo = historial.pop()
  if (previo) (cine = JSON.parse(previo)), todo()
}

function cambio() {
  localStorage.setItem(GUARDADO, JSON.stringify(cine))
  $('codigo').value = codigo()
  dibujarTiempos()
  previsualizar()
}
function todo() {
  elegido = Math.min(elegido, Math.max(0, cine.pasos.length - 1))
  dibujarPasos()
  dibujarActores()
  dibujarFondo()
  cambio()
}

// ─── Pasos ───────────────────────────────────────────────────────────────

const LETRAS_POR_SEGUNDO = 45
const duracion = (p) => (p.tipo === 'decir' ? p.lineas.reduce((t, l) => t + l.length / LETRAS_POR_SEGUNDO + 0.8, 0) : ['sacudir', 'destello', 'sonar'].includes(p.tipo) ? 0 : (p.s ?? 0))
const reloj = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

function dibujarTiempos() {
  let t = 0
  let fin = 0
  cine.pasos.forEach((p, i) => {
    const celda = document.querySelector(`.paso[data-i="${i}"] .t`)
    if (celda) celda.textContent = reloj(t)
    fin = Math.max(fin, t + duracion(p))
    if (!p.junto) t = fin
  })
  $('total').textContent = `${cine.pasos.length} pasos · ~${reloj(fin)} (los diálogos, a ritmo de lectura)`
}

function campo([clave, clase, , etiqueta], p) {
  const v = p[clave]
  const envolver = (html) => (etiqueta ? `<label>${etiqueta} ${html}</label>` : html)
  if (clase === 'num') return envolver(`<input type="number" step="any" data-k="${clave}" value="${v}" />`)
  if (clase === 'color') return envolver(`<input type="color" data-k="${clave}" value="${v}" />`)
  if (clase === 'texto') return envolver(`<input data-k="${clave}" value="${escapar(v)}" />`)
  if (clase === 'lineas') return `<textarea data-k="${clave}" placeholder="una línea por renglón">${escapar(v.join('\n'))}</textarea>`
  if (clase === 'lado') return `<select data-k="${clave}"><option value="1" ${v > 0 ? 'selected' : ''}>→ derecha</option><option value="-1" ${v < 0 ? 'selected' : ''}>← izquierda</option></select>`
  if (clase === 'sonido') return `<select data-k="${clave}">${Object.keys(EFECTOS).map((n) => `<option ${n === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`
  const opciones = (clave === 'quien' ? [['', '(narrador)']] : []).concat(Object.entries(cine.actores).map(([id, a]) => [id, a.nombre]))
  return envolver(`<select data-k="${clave}">${opciones.map(([id, n]) => `<option value="${id}" ${id === v ? 'selected' : ''}>${escapar(n)}</option>`).join('')}</select>`)
}

function dibujarPasos() {
  $('pasos').innerHTML = cine.pasos
    .map(
      (p, i) => `<div class="paso ${i === elegido ? 'elegido' : ''} ${i === sonando ? 'sonando' : ''} ${p.junto ? 'junto' : ''}" data-i="${i}">
        <span class="n">${i + 1}</span><span class="t"></span>
        <select data-tipo>${Object.keys(TIPOS).map((t) => `<option ${t === p.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <div class="campos">${TIPOS[p.tipo].map((c) => campo(c, p)).join('')}
          <label title="No espera: arranca a la vez que el siguiente"><input type="checkbox" data-junto ${p.junto ? 'checked' : ''} /> junto</label></div>
        <div class="acciones"><button data-a="subir" title="Subir">↑</button><button data-a="bajar" title="Bajar">↓</button><button data-a="duplicar" title="Duplicar">⧉</button><button data-a="borrar" title="Borrar">×</button></div>
      </div>`,
    )
    .join('')
  dibujarTiempos()
}

const nuevoPaso = (tipo) => {
  const p = { tipo }
  for (const [clave, clase, defecto] of TIPOS[tipo]) p[clave] = clase === 'actor' ? (clave === 'quien' ? Object.keys(cine.actores)[0] ?? '' : Object.keys(cine.actores)[0] ?? '') : copia(defecto)
  return p
}

$('tipo-nuevo').innerHTML = Object.keys(TIPOS).map((t) => `<option>${t}</option>`).join('')
$('anadir').onclick = () => {
  recordar()
  cine.pasos.splice(elegido + 1, 0, nuevoPaso($('tipo-nuevo').value))
  elegido = Math.min(elegido + 1, cine.pasos.length - 1)
  todo()
}

const filaDe = (e) => e.target.closest('.paso')
$('pasos').addEventListener('focusin', (e) => e.target.matches('input, textarea') && recordar())
$('pasos').onclick = (e) => {
  const fila = filaDe(e)
  if (!fila) return
  const i = +fila.dataset.i
  const accion = e.target.dataset.a
  if (accion) {
    recordar()
    const [p] = cine.pasos.splice(i, 1)
    if (accion === 'subir') cine.pasos.splice(Math.max(0, i - 1), 0, p), (elegido = Math.max(0, i - 1))
    if (accion === 'bajar') cine.pasos.splice(i + 1, 0, p), (elegido = Math.min(cine.pasos.length - 1, i + 1))
    if (accion === 'duplicar') cine.pasos.splice(i, 0, p, copia(p)), (elegido = i + 1)
    if (accion === 'borrar') elegido = Math.min(i, cine.pasos.length - 1)
    return todo()
  }
  if (i !== elegido) {
    document.querySelector('.paso.elegido')?.classList.remove('elegido')
    fila.classList.add('elegido')
    elegido = i
    previsualizar()
  }
}
$('pasos').oninput = (e) => {
  const fila = filaDe(e)
  if (!fila) return
  const p = cine.pasos[fila.dataset.i]
  const k = e.target.dataset.k
  if (k === 'lineas') p.lineas = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean)
  else if (k) p[k] = e.target.type === 'number' || k === 'lado' ? +e.target.value : e.target.value
  else return
  cambio()
}
$('pasos').onchange = (e) => {
  const fila = filaDe(e)
  if (!fila) return
  const i = +fila.dataset.i
  if ('tipo' in e.target.dataset) {
    recordar()
    cine.pasos[i] = { ...nuevoPaso(e.target.value), ...(cine.pasos[i].junto ? { junto: true } : {}) }
    elegido = i
    todo()
  } else if ('junto' in e.target.dataset) {
    recordar()
    if (e.target.checked) cine.pasos[i].junto = true
    else delete cine.pasos[i].junto
    fila.classList.toggle('junto', e.target.checked)
    cambio()
  }
}

// ─── Actores ─────────────────────────────────────────────────────────────

function dibujarActores() {
  $('actores').innerHTML = Object.entries(cine.actores)
    .map(
      ([id, a]) => `<div class="actor" data-id="${id}">
        <input data-k="nombre" value="${escapar(a.nombre)}" />
        <input type="color" data-k="color" value="${a.color}" />
        <input type="color" data-k="pelo" value="${a.pelo}" />
        <input type="color" data-k="piel" value="${a.piel}" />
        <input type="number" data-k="x" value="${a.x}" />
        <input type="number" data-k="y" value="${a.y}" />
        <input type="checkbox" data-k="visible" ${a.visible ? 'checked' : ''} />
        <select data-k="mira"><option value="1" ${a.mira > 0 ? 'selected' : ''}>→</option><option value="-1" ${a.mira < 0 ? 'selected' : ''}>←</option></select>
        <button data-quitar title="Quitar">×</button>
      </div>`,
    )
    .join('')
}
$('actores').addEventListener('focusin', (e) => e.target.matches('input') && recordar())
$('actores').oninput = (e) => {
  const a = cine.actores[e.target.closest('.actor')?.dataset.id]
  const k = e.target.dataset.k
  if (!a || !k) return
  a[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' || k === 'mira' ? +e.target.value : e.target.value
  if (k === 'nombre') dibujarPasos() // los desplegables muestran el nombre
  cambio()
}
$('actores').onclick = (e) => {
  if (!('quitar' in e.target.dataset)) return
  recordar()
  delete cine.actores[e.target.closest('.actor').dataset.id]
  todo()
}
$('mas-actor').onclick = () => {
  recordar()
  let n = 1
  while (`actor${n}` in cine.actores) n++
  cine.actores[`actor${n}`] = { nombre: `Actor ${n}`, color: '#15803d', pelo: '#a16207', piel: '#f5d0a9', x: 320, y: 290, visible: true, mira: 1 }
  todo()
}

// ─── Fondo ───────────────────────────────────────────────────────────────

function dibujarFondo() {
  const f = (cine.fondo ??= copia(EJEMPLO.fondo))
  ;[$('cielo0').value, $('cielo1').value] = f.cielo
  $('suelo').value = f.suelo
  $('horizonte').value = f.horizonte
}
for (const id of ['cielo0', 'cielo1', 'suelo', 'horizonte']) {
  $(id).addEventListener('focusin', recordar)
  $(id).oninput = (e) => {
    if (id === 'suelo') cine.fondo.suelo = e.target.value
    else if (id === 'horizonte') cine.fondo.horizonte = +e.target.value
    else cine.fondo.cielo[+id.at(-1)] = e.target.value
    cambio()
  }
}

// ─── Barra ───────────────────────────────────────────────────────────────

$('deshacer').onclick = deshacer
$('ejemplo').onclick = () => (recordar(), (cine = copia(EJEMPLO)), (elegido = 0), todo())
$('vaciar').onclick = () => (recordar(), (cine = { fondo: copia(EJEMPLO.fondo), actores: {}, pasos: [] }), (elegido = 0), todo())
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.target.matches?.('input, textarea')) e.preventDefault(), deshacer()
})

// ─── Código ──────────────────────────────────────────────────────────────

function codigo() {
  return `export const CINEMATICA = ${JSON.stringify(cine, null, 2)}

// Uso en una escena (plugins dialogos, efectos y sonido si los usa):
//   function intro(m) {
//     reproducirCinematica(m, CINEMATICA, { alTerminar: () => m.ir('juego') })
//   }

// ─── cinematica.js ───
${fuenteCinematica}`
}

$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  const texto = $('codigo').value.trim()
  try {
    const leido = JSON.parse(texto.startsWith('{') ? texto : texto.match(/=\s*(\{[\s\S]*?\n\})/)[1])
    if (!Array.isArray(leido.pasos) || !leido.actores) throw 0
    recordar()
    cine = { fondo: leido.fondo ?? copia(EJEMPLO.fondo), actores: leido.actores, pasos: leido.pasos.filter((p) => p.tipo in TIPOS) }
    elegido = 0
    todo()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Vista en el motor ───────────────────────────────────────────────────

const marcarSonando = (i) => {
  document.querySelector('.paso.sonando')?.classList.remove('sonando')
  sonando = i
  const fila = document.querySelector(`.paso[data-i="${i}"]`)
  fila?.classList.add('sonando')
  fila?.scrollIntoView({ block: 'nearest' })
}

let motor = null
const previsualizar = () => (marcarSonando(-1), motor?.ir('vista', { desde: elegido, reproducir: false }))
async function reproducir(desde) {
  document.activeElement?.blur() // Espacio avanza el diálogo en vez de pulsar el botón otra vez
  const audio = motor.audio?.contexto
  if (audio && audio.state !== 'running') await audio.resume()
  motor.ir('vista', { desde, reproducir: true })
}
$('reproducir').onclick = () => reproducir(0)
$('reproducir-aqui').onclick = () => reproducir(elegido)
$('parar').onclick = previsualizar

// Con andar o mover elegido, un clic en la vista coloca el destino
$('vista').onclick = (e) => {
  const p = cine.pasos[elegido]
  if (!p || !('x' in p)) return
  const r = e.target.getBoundingClientRect()
  recordar()
  p.x = Math.round(((e.clientX - r.left) / r.width) * ANCHO)
  if ('y' in p) p.y = Math.round(((e.clientY - r.top) / r.height) * ALTO)
  dibujarPasos()
  cambio()
  motor.ir('vista', { desde: elegido + 1, reproducir: false })
}

motor = crearMotor({
  canvas: '#vista',
  ancho: ANCHO,
  alto: ALTO,
  fondo: '#000',
  teclaPausa: null,
  plugins: [dialogos(), efectos(), sonido({ teclaSilencio: null })],
  inicial: 'vista',
  escenas: {
    vista(m, { desde = 0, reproducir = false } = {}) {
      m.sinPausa()
      reproducirCinematica(m, copia(cine), {
        desde,
        reproducir,
        alPaso: reproducir ? marcarSonando : undefined,
        alTerminar: () => m.despues(1, previsualizar),
      })
    },
  },
})

todo()
