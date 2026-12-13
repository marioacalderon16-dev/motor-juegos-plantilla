/**
 * juegos/dialogos/editor.js — editor de árboles de diálogo para el plugin «dialogos»
 *
 * Los nodos se dibujan como un grafo por columnas (distancia desde el inicio) y se prueban
 * en el motor con el mismo conversar() que se exporta. Se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { dialogos } from '@motor/plugins'
import { conversar } from './conversar.js'
import fuenteConversar from './conversar.js?raw'

const GUARDADO = 'editor-dialogos'
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const recortar = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

const EJEMPLO = {
  inicio: 'saludo',
  nodos: {
    saludo: {
      quien: 'Farera',
      lineas: ['¿Otra vez por aquí con esta tormenta?', 'El faro lleva tres noches sin encenderse.'],
      opciones: [
        { texto: '¿Qué le pasa al faro?', ir: 'faro' },
        { texto: 'Traigo el aceite.', ir: 'aceite', si: 'tieneAceite' },
        { texto: 'Ya me iba.', ir: 'adios' },
      ],
    },
    faro: { quien: 'Farera', lineas: ['Se acabó el aceite de la lámpara.', 'El mercader del puerto tiene, pero no fía.'], ir: 'saludo', fija: 'sabeDelAceite' },
    aceite: { quien: 'Farera', lineas: ['¡Por fin! Esta noche los barcos volverán a casa.'], fija: 'faroEncendido' },
    adios: { quien: 'Farera', lineas: ['Ten cuidado con las rocas.'] },
  },
}

// ─── Estado ──────────────────────────────────────────────────────────────

let dialogo = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null') ?? copia(EJEMPLO)
let elegido = dialogo.inicio
let marcas = {}
const historial = []

const nodo = () => dialogo.nodos[elegido]
const ids = () => Object.keys(dialogo.nodos)

function recordar() {
  historial.push(JSON.stringify({ dialogo, elegido }))
  if (historial.length > 100) historial.shift()
}
function deshacer() {
  const previo = historial.pop()
  if (!previo) return
  ;({ dialogo, elegido } = JSON.parse(previo))
  todo()
}

// Cambio de datos: guarda y redibuja lo que no tiene el foco
function cambio() {
  localStorage.setItem(GUARDADO, JSON.stringify(dialogo))
  dibujarGrafo()
  $('codigo').value = codigo()
}
function todo() {
  if (!dialogo.nodos[elegido]) elegido = dialogo.inicio in dialogo.nodos ? dialogo.inicio : ids()[0]
  dibujarNodo()
  cambio()
}

const nombreLibre = (base) => {
  let n = base
  for (let i = 2; n in dialogo.nodos; i++) n = base + i
  return n
}

// ─── Grafo ───────────────────────────────────────────────────────────────

const [W, H, COL, FILA, MARGEN] = [160, 48, 270, 70, 40]

const salidas = (n) => [...(n.opciones ?? []).map((o) => ({ ir: o.ir, texto: o.texto, si: o.si })), ...(n.ir && !n.opciones?.length ? [{ ir: n.ir, texto: '' }] : [])]

function colocar() {
  const columna = {}
  const cola = dialogo.inicio in dialogo.nodos ? [dialogo.inicio] : []
  if (cola.length) columna[dialogo.inicio] = 0
  while (cola.length) {
    const id = cola.shift()
    for (const { ir } of salidas(dialogo.nodos[id]))
      if (ir in dialogo.nodos && !(ir in columna)) (columna[ir] = columna[id] + 1), cola.push(ir)
  }
  const sueltos = Math.max(-1, ...Object.values(columna)) + 1
  const filas = {}
  const pos = {}
  for (const id of ids()) {
    const c = columna[id] ?? sueltos
    const f = (filas[c] = (filas[c] ?? -1) + 1)
    pos[id] = { x: MARGEN + c * COL, y: MARGEN + f * FILA }
  }
  return pos
}

function dibujarGrafo() {
  const pos = colocar()
  const ancho = Math.max(...Object.values(pos).map((p) => p.x)) + W + MARGEN
  const alto = Math.max(...Object.values(pos).map((p) => p.y)) + H + MARGEN
  let flechas = ''
  let cajas = ''
  for (const [id, n] of Object.entries(dialogo.nodos)) {
    const a = pos[id]
    salidas(n).forEach(({ ir, texto, si }, i, todas) => {
      const x1 = a.x + W
      const y1 = a.y + H / 2 + (i - (todas.length - 1) / 2) * 8
      const b = pos[ir]
      if (!b) {
        if (ir) flechas += `<path class="flecha roto" d="M${x1},${y1} h30" /><text class="etiqueta" x="${x1 + 34}" y="${y1 + 3}" fill="#f87171">${escapar(ir)}?</text>`
        return
      }
      const etiqueta = texto && escapar(recortar((si ? '¿' + si + '? ' : '') + texto, 26))
      if (b.x > a.x) {
        const [x2, y2] = [b.x, b.y + H / 2]
        const curva = Math.max(40, (x2 - x1) / 2)
        flechas += `<path class="flecha" marker-end="url(#punta)" d="M${x1},${y1} C${x1 + curva},${y1} ${x2 - curva},${y2} ${x2 - 4},${y2}" />`
        if (etiqueta) flechas += `<text class="etiqueta" x="${x2 - 8}" y="${y2 - 6}" text-anchor="end">${etiqueta}</text>`
      } else {
        // Vuelta atrás o a la misma columna: arco por encima hasta el borde superior del destino
        const [x2, y2] = [b.x + W / 2, b.y]
        const cima = Math.min(a.y, b.y) - 30
        flechas += `<path class="flecha" marker-end="url(#punta)" d="M${x1},${y1} C${x1 + 40},${cima} ${x2},${cima} ${x2},${y2 - 4}" />`
        if (etiqueta) flechas += `<text class="etiqueta" x="${x2 + 6}" y="${cima + 6}">${etiqueta}</text>`
      }
    })
    const clases = ['nodo', id === dialogo.inicio && 'inicio', id === elegido && 'elegido'].filter(Boolean).join(' ')
    cajas += `<g class="${clases}" data-id="${escapar(id)}" transform="translate(${a.x},${a.y})">
      <rect width="${W}" height="${H}" rx="6" />
      <text class="quien" x="10" y="17">${escapar(recortar(n.quien || 'narrador', 22))}${n.fija ? ' ✱' : ''}</text>
      <text x="10" y="36">${escapar(recortar(n.lineas[0] ?? '', 24))}</text>
      <title>${escapar(id)}</title>
    </g>`
  }
  $('grafo').innerHTML = `<svg width="${ancho}" height="${alto}">
    <defs><marker id="punta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#475569" /></marker></defs>
    ${flechas}${cajas}</svg>`
}

$('grafo').onclick = (e) => {
  const g = e.target.closest('.nodo')
  if (!g || g.dataset.id === elegido) return
  elegido = g.dataset.id
  dibujarNodo()
  dibujarGrafo()
}

// ─── Panel del nodo ──────────────────────────────────────────────────────

const opcionesDestino = (actual) =>
  `<option value="">(fin)</option>` + ids().map((id) => `<option ${id === actual ? 'selected' : ''}>${escapar(id)}</option>`).join('') + (actual && !(actual in dialogo.nodos) ? `<option selected>${escapar(actual)}</option>` : '')

function dibujarNodo() {
  const n = nodo()
  $('id').value = elegido
  $('quien').value = n.quien ?? ''
  $('lineas').value = n.lineas.join('\n')
  $('fija').value = n.fija ?? ''
  $('ir').innerHTML = opcionesDestino(n.ir)
  $('ir').disabled = !!n.opciones?.length
  $('opciones').innerHTML = (n.opciones ?? [])
    .map(
      (o, i) => `<div class="opcion" data-i="${i}">
        <input data-k="texto" value="${escapar(o.texto)}" />
        <select data-k="ir">${opcionesDestino(o.ir)}</select>
        <input data-k="si" value="${escapar(o.si ?? '')}" placeholder="marca / !marca" />
        <input data-k="fija" value="${escapar(o.fija ?? '')}" />
        <button data-quitar title="Quitar">×</button>
      </div>`,
    )
    .join('')
}

// Antes de editar un campo se guarda una copia para Deshacer (una por cada vez que entra el foco)
$('nodo').addEventListener('focusin', recordar)
$('opciones').addEventListener('focusin', (e) => e.target.matches('input') && recordar())

const ponerTexto = (clave) => (e) => {
  const v = e.target.value.trim()
  if (v) nodo()[clave] = v
  else delete nodo()[clave]
  cambio()
}
$('quien').oninput = ponerTexto('quien')
$('fija').oninput = ponerTexto('fija')
$('lineas').oninput = (e) => {
  nodo().lineas = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean)
  cambio()
}
$('ir').onchange = (e) => ponerTexto('ir')(e)

// Renombrar cambia también todas las referencias
$('id').onchange = (e) => {
  const nuevo = e.target.value.trim().replace(/\s+/g, '_')
  if (!nuevo || nuevo === elegido || nuevo in dialogo.nodos) return (e.target.value = elegido)
  const nodos = {}
  for (const [id, n] of Object.entries(dialogo.nodos)) nodos[id === elegido ? nuevo : id] = n
  for (const n of Object.values(nodos)) {
    if (n.ir === elegido) n.ir = nuevo
    for (const o of n.opciones ?? []) if (o.ir === elegido) o.ir = nuevo
  }
  if (dialogo.inicio === elegido) dialogo.inicio = nuevo
  dialogo.nodos = nodos
  elegido = nuevo
  todo()
}

$('opciones').oninput = (e) => {
  const fila = e.target.closest('.opcion')
  if (!fila || !e.target.dataset.k) return
  const o = nodo().opciones[fila.dataset.i]
  const v = e.target.value.trim()
  if (v || e.target.dataset.k === 'texto') o[e.target.dataset.k] = v
  else delete o[e.target.dataset.k]
  cambio()
}
$('opciones').onclick = (e) => {
  if (!('quitar' in e.target.dataset)) return
  recordar()
  nodo().opciones.splice(e.target.closest('.opcion').dataset.i, 1)
  if (!nodo().opciones.length) delete nodo().opciones
  todo()
}
$('mas-opcion').onclick = () => {
  recordar()
  ;(nodo().opciones ??= []).push({ texto: 'Nueva opción', ir: '' })
  todo()
}

// ─── Barra ───────────────────────────────────────────────────────────────

$('nuevo').onclick = () => {
  recordar()
  const id = nombreLibre('nodo')
  dialogo.nodos[id] = { quien: nodo()?.quien, lineas: ['…'] }
  if (nodo() && !nodo().ir && !nodo().opciones?.length) nodo().ir = id // enlaza con el elegido si acababa ahí
  elegido = id
  todo()
  $('lineas').select()
}
$('duplicar').onclick = () => {
  recordar()
  const id = nombreLibre(elegido)
  dialogo.nodos[id] = copia(nodo())
  elegido = id
  todo()
}
$('borrar').onclick = () => {
  if (ids().length === 1) return
  recordar()
  delete dialogo.nodos[elegido]
  if (dialogo.inicio === elegido) dialogo.inicio = ids()[0]
  todo()
}
$('inicio').onclick = () => {
  recordar()
  dialogo.inicio = elegido
  todo()
}
$('deshacer').onclick = deshacer
$('ejemplo').onclick = () => {
  recordar()
  dialogo = copia(EJEMPLO)
  elegido = dialogo.inicio
  todo()
}
$('vaciar').onclick = () => {
  recordar()
  dialogo = { inicio: 'inicio', nodos: { inicio: { lineas: ['…'] } } }
  elegido = 'inicio'
  todo()
}
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.target.matches?.('input, textarea')) e.preventDefault(), deshacer()
})

// ─── Código ──────────────────────────────────────────────────────────────

function codigo() {
  return `export const DIALOGO = ${JSON.stringify(dialogo, null, 2)}

// Uso (con el plugin dialogos instalado):
//   const marcas = {}   // guárdalo donde viva el estado del juego
//   conversar(m, DIALOGO, { estado: marcas, alTerminar: (marcas) => … })

// ─── conversar.js ───
${fuenteConversar}`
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
    if (!leido.nodos || !Object.keys(leido.nodos).length) throw 0
    for (const n of Object.values(leido.nodos)) n.lineas = [].concat(n.lineas ?? [])
    recordar()
    dialogo = { inicio: leido.inicio in leido.nodos ? leido.inicio : Object.keys(leido.nodos)[0], nodos: leido.nodos }
    elegido = dialogo.inicio
    todo()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Prueba en el motor ──────────────────────────────────────────────────

let escena = null
let hablando = false
const mostrarMarcas = () => ($('estado').textContent = 'marcas: ' + (Object.keys(marcas).join(', ') || '(ninguna)'))

function probar(desde) {
  if (!escena || hablando) return
  document.activeElement?.blur() // que Espacio avance el diálogo y no vuelva a pulsar el botón
  hablando = true
  conversar(escena, dialogo, {
    desde,
    estado: marcas,
    alTerminar: () => {
      hablando = false
      mostrarMarcas()
    },
  })
}
$('probar-inicio').onclick = () => probar(dialogo.inicio)
$('probar-aqui').onclick = () => probar(elegido)
$('olvidar').onclick = () => ((marcas = {}), mostrarMarcas())

crearMotor({
  canvas: '#vista',
  ancho: 640,
  alto: 360,
  fondo: '#0b1120',
  teclaPausa: null,
  plugins: [dialogos()],
  inicial: 'vista',
  escenas: {
    vista(m) {
      escena = m
      m.dibujar(() => {
        const l = m.lienzo
        l.rect(0, 0, 640, 360, '#0b1120')
        l.rect(0, 250, 640, 110, '#111827')
        if (!hablando) l.texto('Pulsa ▶ para probar el diálogo', 320, 130, { tamano: 18, color: '#475569', alinear: 'center' })
      })
    },
  },
})

mostrarMarcas()
todo()
