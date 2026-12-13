/**
 * juegos/interfaz/editor.js — editor de interfaz (HUD) para la capa 'encima'
 *
 * Paneles, barras, textos con {datos}, iconos y anillos sobre la pantalla del juego. La vista
 * usa el mismo dibujarInterfaz que se exporta. Se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { dibujarInterfaz } from './interfaz.js'
import fuente from './interfaz.js?raw'

const GUARDADO = 'editor-interfaz'
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))
const escapar = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const NUEVOS = {
  panel: { w: 200, h: 60, color: '#0f172a', borde: '#475569', radio: 8, opacidad: 0.85 },
  barra: { w: 160, h: 14, valor: 'mana', maximo: 100, color: '#38bdf8', fondo: '#0b1120', radio: 7 },
  texto: { w: 160, h: 20, texto: 'Puntos: {puntos}', color: '#f8fafc', alinear: 'left' },
  iconos: { w: 120, h: 20, valor: 'vida', maximo: 'vidaMax', forma: 'corazon', color: '#ef4444', vacio: '#334155' },
  anillo: { w: 48, h: 48, valor: 'carga', maximo: 100, color: '#fde047', fondo: '#1e293b', grosor: 6 },
}
// Propiedades editables de cada tipo: [clave, clase]
const CAMPOS = {
  panel: [['color', 'color'], ['borde', 'color?'], ['radio', 'num'], ['opacidad', 'num']],
  barra: [['valor', 'valor'], ['maximo', 'valor'], ['color', 'color'], ['fondo', 'color'], ['radio', 'num']],
  texto: [['texto', 'texto'], ['color', 'color'], ['alinear', ['left', 'center', 'right']]],
  iconos: [['valor', 'valor'], ['maximo', 'valor'], ['forma', ['corazon', 'estrella', 'circulo', 'caja']], ['color', 'color'], ['vacio', 'color']],
  anillo: [['valor', 'valor'], ['maximo', 'valor'], ['color', 'color'], ['fondo', 'color'], ['grosor', 'num']],
}

const EJEMPLO = {
  resolucion: '640x360',
  elementos: [
    { tipo: 'iconos', x: 16, y: 16, w: 132, h: 20, valor: 'vida', maximo: 'vidaMax', forma: 'corazon', color: '#ef4444', vacio: '#334155' },
    { tipo: 'barra', x: 16, y: 44, w: 132, h: 10, valor: 'mana', maximo: 100, color: '#38bdf8', fondo: '#0b1120', radio: 5 },
    { tipo: 'texto', x: 424, y: 16, w: 200, h: 22, texto: '{puntos} pts', color: '#fde047', alinear: 'right' },
    { tipo: 'panel', x: 196, y: 300, w: 248, h: 44, color: '#0f172a', borde: '#475569', radio: 8, opacidad: 0.85 },
    { tipo: 'texto', x: 208, y: 312, w: 180, h: 18, texto: 'Nivel {nivel} · Monedas {monedas}', color: '#e2e8f0', alinear: 'left' },
    { tipo: 'anillo', x: 392, y: 302, w: 40, h: 40, valor: 'carga', maximo: 100, color: '#fde047', fondo: '#1e293b', grosor: 5 },
  ],
  datos: { vida: 4, vidaMax: 6, mana: 70, puntos: 1250, nivel: 3, monedas: 42, carga: 60 },
}

// ─── Estado ──────────────────────────────────────────────────────────────

let estado = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null') ?? copia(EJEMPLO)
let elegido = -1
let fondo = 0
let animar = false
const historial = []
const tam = () => estado.resolucion.split('x').map(Number)
const actual = () => estado.elementos[elegido]

const recordar = () => {
  historial.push(JSON.stringify(estado))
  if (historial.length > 100) historial.shift()
}
function deshacer() {
  const previo = historial.pop()
  if (!previo) return
  const res = estado.resolucion
  estado = JSON.parse(previo)
  elegido = Math.min(elegido, estado.elementos.length - 1)
  if (res !== estado.resolucion) montar()
  todo()
}

function guardar() {
  localStorage.setItem(GUARDADO, JSON.stringify(estado))
  $('codigo').value = codigo()
}
function todo() {
  dibujarCapas()
  dibujarPropiedades()
  dibujarDatos()
  guardar()
}

// ─── Datos de prueba: las variables que usan los elementos ──────────────

function variables() {
  const nombres = new Set()
  for (const e of estado.elementos) {
    for (const k of ['valor', 'maximo']) if (typeof e[k] === 'string' && e[k] && !Number.isFinite(+e[k])) nombres.add(e[k])
    if (e.texto) for (const [, n] of e.texto.matchAll(/\{(\w+)\}/g)) nombres.add(n)
  }
  return [...nombres]
}
const tope = (n) => (/max/i.test(n) ? 10 : /punt|monedas|oro/i.test(n) ? 9999 : /vida|nivel/i.test(n) ? 10 : 100)

function dibujarDatos() {
  $('datos').innerHTML =
    variables()
      .map((n) => {
        estado.datos[n] ??= Math.round(tope(n) / 2)
        return `<div class="dato"><span>${escapar(n)}</span><input type="range" data-n="${escapar(n)}" min="0" max="${tope(n)}" value="${estado.datos[n]}" /><output>${estado.datos[n]}</output></div>`
      })
      .join('') || '<p class="ayuda">Usa un nombre en «valor» o {nombre} en un texto.</p>'
}
$('datos').oninput = (e) => {
  const n = e.target.dataset.n
  if (!n) return
  estado.datos[n] = +e.target.value
  e.target.nextElementSibling.textContent = e.target.value
  guardar()
}
// Con «Animar», los datos suben y bajan solos (sin tocar los guardados)
const datosVista = (t) =>
  animar ? Object.fromEntries(Object.entries(estado.datos).map(([n, v], i) => [n, /max/i.test(n) ? v : Math.round(((Math.sin(t * 1.3 + i) + 1) / 2) * (tope(n) === 9999 ? v * 2 : tope(n)))])) : estado.datos

// ─── Capas y propiedades ────────────────────────────────────────────────

const describir = (e) => (e.tipo === 'texto' ? e.texto : ['barra', 'iconos', 'anillo'].includes(e.tipo) ? e.valor : '')
function dibujarCapas() {
  // La de arriba de la lista se dibuja la última (encima)
  $('capas').innerHTML = estado.elementos
    .map((e, i) => ({ e, i }))
    .reverse()
    .map(({ e, i }) => `<div data-i="${i}" class="${i === elegido ? 'elegida' : ''}">${e.tipo} <span>${escapar(String(describir(e)).slice(0, 16))}</span></div>`)
    .join('')
}
$('capas').onclick = (e) => {
  const fila = e.target.closest('[data-i]')
  if (fila) elegir(+fila.dataset.i)
}
function elegir(i) {
  elegido = i
  dibujarCapas()
  dibujarPropiedades()
}

function campo([k, clase], e) {
  const v = e[k] ?? ''
  if (Array.isArray(clase)) return `<select data-k="${k}">${clase.map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`
  if (clase === 'color') return `<input type="color" data-k="${k}" value="${v}" />`
  if (clase === 'color?') return `<span style="display:flex;gap:4px"><input type="checkbox" data-con="${k}" ${v ? 'checked' : ''} /><input type="color" data-k="${k}" value="${v || '#475569'}" ${v ? '' : 'disabled'} /></span>`
  if (clase === 'num') return `<input type="number" step="any" data-k="${k}" value="${v}" />`
  return `<input data-k="${k}" value="${escapar(v)}" ${clase === 'valor' ? 'placeholder="número o dato"' : ''} />`
}
function dibujarPropiedades() {
  const e = actual()
  if (!e) return ($('propiedades').innerHTML = '<p class="ayuda">Elige un elemento.</p>')
  $('propiedades').innerHTML =
    `<div class="xywh">${['x', 'y', 'w', 'h'].map((k) => `<input type="number" data-k="${k}" value="${e[k]}" title="${k}" />`).join('')}</div>` +
    CAMPOS[e.tipo].map((c) => `<label class="campo"><span>${c[0]}</span>${campo(c, e)}</label>`).join('')
}
$('propiedades').addEventListener('focusin', recordar)
$('propiedades').oninput = (ev) => {
  const e = actual()
  const k = ev.target.dataset.k
  if (!e || !k) return
  const v = ev.target.value
  e[k] = ev.target.type === 'number' ? +v : (k === 'valor' || k === 'maximo') && v !== '' && Number.isFinite(+v) ? +v : v
  if (k === 'valor' || k === 'maximo' || k === 'texto') dibujarDatos(), dibujarCapas()
  guardar()
}
$('propiedades').onchange = (ev) => {
  const k = ev.target.dataset.con
  if (!k) return
  recordar()
  actual()[k] = ev.target.checked ? ev.target.nextElementSibling.value : null
  dibujarPropiedades()
  guardar()
}

$('anadir').innerHTML = Object.keys(NUEVOS).map((t) => `<button data-t="${t}">${t}</button>`).join('')
$('anadir').onclick = (ev) => {
  const t = ev.target.dataset.t
  if (!t) return
  recordar()
  const [w, h] = tam()
  const n = NUEVOS[t]
  estado.elementos.push({ tipo: t, x: Math.round((w - n.w) / 2), y: Math.round((h - n.h) / 2), ...copia(n) })
  elegido = estado.elementos.length - 1
  todo()
}

const mover = (de, a) => {
  if (elegido < 0 || a < 0 || a >= estado.elementos.length) return
  recordar()
  const [e] = estado.elementos.splice(de, 1)
  estado.elementos.splice(a, 0, e)
  elegido = a
  todo()
}
$('subir').onclick = () => mover(elegido, elegido + 1)
$('bajar').onclick = () => mover(elegido, elegido - 1)
const duplicar = () => {
  if (!actual()) return
  recordar()
  estado.elementos.push({ ...copia(actual()), x: actual().x + 8, y: actual().y + 8 })
  elegido = estado.elementos.length - 1
  todo()
}
const borrar = () => {
  if (!actual()) return
  recordar()
  estado.elementos.splice(elegido, 1)
  elegido = -1
  todo()
}
$('duplicar').onclick = duplicar
$('borrar').onclick = borrar

addEventListener('keydown', (ev) => {
  if (ev.target.matches?.('input, textarea, select')) return
  const e = actual()
  if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyZ') return ev.preventDefault(), deshacer()
  if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyD') return ev.preventDefault(), duplicar()
  if (!e) return
  if (ev.key === 'Delete' || ev.key === 'Backspace') return ev.preventDefault(), borrar()
  const paso = ev.shiftKey ? 10 : 1
  const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[ev.key]
  if (!d) return
  ev.preventDefault()
  recordar()
  e.x += d[0]
  e.y += d[1]
  dibujarPropiedades()
  guardar()
})

$('resolucion').onchange = (ev) => {
  recordar()
  estado.resolucion = ev.target.value
  guardar()
  montar()
}
$('fondo').onclick = () => (fondo = (fondo + 1) % 3)
$('animar').onclick = (ev) => ev.target.classList.toggle('activa', (animar = !animar))

// ─── Código ──────────────────────────────────────────────────────────────

function codigo() {
  const datos = variables().join(', ')
  return `export const INTERFAZ = [
${estado.elementos.map((e) => '  ' + JSON.stringify(e)).join(',\n')}
]

// Uso (pantalla de ${estado.resolucion.replace('x', ' × ')}):
//   m.dibujar(() => dibujarInterfaz(m.lienzo, INTERFAZ, { ${datos} }), { capa: 'encima' })

// ─── interfaz.js ───
${fuente}`
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  try {
    const lista = JSON.parse($('codigo').value.match(/INTERFAZ\s*=\s*(\[[\s\S]*?\n\])/)?.[1] ?? $('codigo').value)
    if (!Array.isArray(lista) || lista.some((e) => !CAMPOS[e.tipo])) throw 0
    recordar()
    estado.elementos = lista
    elegido = -1
    todo()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Vista en el motor ──────────────────────────────────────────────────

let motor = null
let lienzo = null

// Una escena de juego de fondo, para ver la interfaz sobre algo
function dibujarFondo(l, w, h, t) {
  if (fondo === 1) return l.rect(0, 0, w, h, '#e2e8f0')
  if (fondo === 2) {
    l.rect(0, 0, w, h, '#0b1120')
    for (let x = 0; x < w; x += 16) l.rect(x, 0, 1, h, '#1e293b')
    for (let y = 0; y < h; y += 16) l.rect(0, y, w, 1, '#1e293b')
    return
  }
  l.rect(0, 0, w, h * 0.7, '#1e3a5f')
  l.rect(0, h * 0.7, w, h * 0.3, '#3f6212')
  for (let i = 0; i < 6; i++) l.rect(((i * 137 + t * 20) % (w + 80)) - 40, h * 0.15 + (i % 3) * 22, 60, 14, '#ffffff22')
  l.rect(w * 0.45, h * 0.7 - 28, 18, 28, '#f97316')
}

function montar() {
  motor?.destruir()
  lienzo = document.createElement('canvas')
  lienzo.id = 'vista'
  $('vista').replaceWith(lienzo)
  const [w, h] = tam()
  $('resolucion').value = estado.resolucion
  escuchar(lienzo, w, h)
  motor = crearMotor({
    canvas: lienzo,
    ancho: w,
    alto: h,
    fondo: '#000',
    teclaPausa: null,
    inicial: 'vista',
    escenas: {
      vista(m) {
        m.sinPausa()
        let t = 0
        m.cadaFotograma((dt) => (t += dt))
        m.dibujar(() => {
          const l = m.lienzo
          dibujarFondo(l, w, h, t)
          dibujarInterfaz(l, estado.elementos, datosVista(t))
          const e = actual()
          if (!e) return
          l.ctx.save()
          l.ctx.strokeStyle = '#fde047'
          l.ctx.setLineDash([4, 3])
          l.ctx.strokeRect(e.x - 0.5, e.y - 0.5, e.w + 1, e.h + 1)
          l.ctx.setLineDash([])
          l.ctx.fillStyle = '#fde047'
          l.ctx.fillRect(e.x + e.w - 4, e.y + e.h - 4, 8, 8)
          l.ctx.restore()
        })
      },
    },
  })
}

function escuchar(c, w, h) {
  const punto = (ev) => {
    const r = c.getBoundingClientRect()
    const k = Math.min(r.width / w, r.height / h)
    return { x: (ev.clientX - r.left - (r.width - w * k) / 2) / k, y: (ev.clientY - r.top - (r.height - h * k) / 2) / k }
  }
  const ajustar = (v) => ($('rejilla').checked ? Math.round(v / 4) * 4 : Math.round(v))
  let arrastre = null
  c.onpointerdown = (ev) => {
    const p = punto(ev)
    const e = actual()
    if (e && Math.abs(p.x - (e.x + e.w)) < 8 && Math.abs(p.y - (e.y + e.h)) < 8) {
      recordar()
      arrastre = { modo: 'tamano' }
    } else {
      const i = estado.elementos.findLastIndex((e) => p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h)
      elegir(i)
      if (i < 0) return
      recordar()
      arrastre = { modo: 'mover', dx: actual().x - p.x, dy: actual().y - p.y }
    }
    c.setPointerCapture(ev.pointerId)
  }
  c.onpointermove = (ev) => {
    const p = punto(ev)
    const e = actual()
    if (!arrastre) {
      const sobreEsquina = e && Math.abs(p.x - (e.x + e.w)) < 8 && Math.abs(p.y - (e.y + e.h)) < 8
      c.style.cursor = sobreEsquina ? 'nwse-resize' : estado.elementos.some((e) => p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h) ? 'move' : 'default'
      return
    }
    if (arrastre.modo === 'mover') Object.assign(e, { x: ajustar(p.x + arrastre.dx), y: ajustar(p.y + arrastre.dy) })
    else Object.assign(e, { w: Math.max(4, ajustar(p.x - e.x)), h: Math.max(4, ajustar(p.y - e.y)) })
    dibujarPropiedades()
    guardar()
  }
  c.onpointerup = () => (arrastre = null)
}

montar()
todo()
