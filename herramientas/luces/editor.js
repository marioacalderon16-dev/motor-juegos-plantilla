/**
 * juegos/luces/editor.js — diseñador de luces para el plugin «luces»
 *
 * Las luces son entidades { pos, luz } de verdad sobre un mapa del plugin «mapa»: lo que
 * ves es lo que dará el juego. Se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { mapa, luces } from '@motor/plugins'

const GUARDADO = 'disenador-luces'
const TAM = 40
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))

const TIPOS = {
  antorcha: { radio: 110, intensidad: 0.95, color: '#fb923c', parpadeo: 0.6 },
  hoguera: { radio: 170, intensidad: 1, color: '#f97316', parpadeo: 0.9 },
  vela: { radio: 55, intensidad: 0.8, color: '#fde68a', parpadeo: 0.4 },
  ventana: { radio: 90, intensidad: 0.7, color: '#bfdbfe', parpadeo: 0 },
  farola: { radio: 140, intensidad: 0.9, color: '#fef3c7', parpadeo: 0.05 },
  cristal: { radio: 80, intensidad: 0.85, color: '#a78bfa', parpadeo: 0.2 },
  blanca: { radio: 110, intensidad: 1, color: null, parpadeo: 0 },
}

const MUESTRA = {
  filas: [
    '################',
    '#......#.......#',
    '#......#.......#',
    '#..............#',
    '#......#.......#',
    '####.###########',
    '#..............#',
    '#..............#',
    '#..............#',
    '################',
  ],
  solidos: '#',
  colores: { '#': '#44403c', '.': '#78716c' },
}

// El mapa del editor de mapas, si lo hay: sus filas, sus sólidos y sus colores
function mapaDelEditor() {
  const guardado = JSON.parse(localStorage.getItem('editor-mapas') ?? 'null')
  if (!guardado) return null
  const { paleta, celdas } = guardado
  const cuenta = {}
  for (const fila of celdas) for (const ch of fila) cuenta[ch] = (cuenta[ch] ?? 0) + 1
  const suelos = paleta.filter((s) => s.tipo === 'suelo')
  const suelo = suelos.sort((a, b) => (cuenta[b.ch] ?? 0) - (cuenta[a.ch] ?? 0))[0]?.color ?? '#78716c'
  return {
    filas: celdas.map((f) => f.join('')),
    solidos: paleta.filter((s) => s.tipo === 'solido').map((s) => s.ch).join(''),
    colores: Object.fromEntries(paleta.map((s) => [s.ch, s.tipo === 'suelo' || s.tipo === 'solido' ? s.color : suelo])),
  }
}

// ─── Estado ──────────────────────────────────────────────────────────────

const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null')
let estado = guardado ?? {
  ambiente: { oscuridad: 0.9, color: '#06040c' },
  luces: [
    { x: 140, y: 120, ...TIPOS.antorcha },
    { x: 460, y: 110, ...TIPOS.cristal },
    { x: 320, y: 300, ...TIPOS.hoguera },
  ],
  origen: 'muestra',
}
let elegida = -1
let tipo = 'antorcha'
let conAntorcha = false
let conMarcas = true
const historial = []

const recordar = () => {
  historial.push(JSON.stringify(estado))
  if (historial.length > 100) historial.shift()
}
function deshacer() {
  const previo = historial.pop()
  if (!previo) return
  const origen = estado.origen
  const color = estado.ambiente.color
  estado = JSON.parse(previo)
  elegida = -1
  if (origen !== estado.origen || color !== estado.ambiente.color) montar()
  else sincronizar()
  panel()
}

function guardar() {
  localStorage.setItem(GUARDADO, JSON.stringify(estado))
  $('codigo').value = codigo()
}

// ─── Motor ───────────────────────────────────────────────────────────────

let motor = null
let escena = null
let entidades = [] // una por luz, en el mismo orden
let raton = null
let foco = null // la luz del héroe con antorcha

function montar() {
  motor?.destruir()
  $('zona').innerHTML = '<canvas></canvas>'
  const lienzo = $('zona').firstElementChild
  const base = (estado.origen === 'editor' && mapaDelEditor()) || MUESTRA
  const [ancho, alto] = [Math.max(...base.filas.map((f) => f.length)) * TAM, base.filas.length * TAM]
  escuchar(lienzo, ancho, alto)
  motor = crearMotor({
    canvas: lienzo,
    ancho,
    alto,
    fondo: '#000',
    teclaPausa: null,
    plugins: [mapa(), luces({ oscuridad: estado.ambiente.oscuridad, color: estado.ambiente.color })],
    inicial: 'vista',
    escenas: {
      vista(m) {
        escena = m
        m.sinPausa()
        m.cargarMapa(base.filas, { tam: TAM, solidos: base.solidos, colores: base.colores })
        entidades = []
        foco = null
        sincronizar()
        m.dibujar(
          () => {
            if (foco) Object.assign(foco.pos, raton ?? { x: -999, y: -999 })
            if (!conMarcas) return
            const l = m.lienzo
            estado.luces.forEach((luz, i) => {
              const ctx = l.ctx
              ctx.save()
              ctx.strokeStyle = i === elegida ? '#fde047' : '#ffffff55'
              ctx.setLineDash(i === elegida ? [] : [4, 4])
              ctx.beginPath()
              ctx.arc(luz.x, luz.y, luz.radio, 0, Math.PI * 2)
              if (i === elegida) ctx.stroke()
              ctx.setLineDash([])
              ctx.beginPath()
              ctx.arc(luz.x, luz.y, 7, 0, Math.PI * 2)
              ctx.fillStyle = luz.color ?? '#ffffff'
              ctx.fill()
              ctx.stroke()
              ctx.restore()
            })
          },
          { capa: 'encima' },
        )
      },
    },
  })
}

// Pone las entidades al día con estado.luces (crea, quita o muta: son objetos planos)
function sincronizar() {
  if (!escena) return
  escena.oscuridad.set(estado.ambiente.oscuridad)
  while (entidades.length > estado.luces.length) escena.mundo.eliminar(entidades.pop())
  estado.luces.forEach(({ x, y, ...luz }, i) => {
    const e = entidades[i]
    if (!e) entidades[i] = escena.mundo.crear({ pos: { x, y }, luz: { ...luz } })
    else Object.assign(e.pos, { x, y }), Object.assign(e.luz, luz)
  })
  if (conAntorcha && !foco) foco = escena.mundo.crear({ pos: { x: -999, y: -999 }, luz: { ...TIPOS.antorcha } })
  if (!conAntorcha && foco) escena.mundo.eliminar(foco), (foco = null)
  guardar()
}

// ─── Ratón sobre la vista ────────────────────────────────────────────────

function escuchar(lienzo, ancho, alto) {
  const punto = (e) => {
    const r = lienzo.getBoundingClientRect()
    // object-fit: contain deja bandas: se calcula la zona real del dibujo
    const k = Math.min(r.width / ancho, r.height / alto)
    const [ox, oy] = [(r.width - ancho * k) / 2, (r.height - alto * k) / 2]
    return { x: Math.round((e.clientX - r.left - ox) / k), y: Math.round((e.clientY - r.top - oy) / k) }
  }
  const tocada = (p) => estado.luces.findLastIndex((l) => Math.hypot(l.x - p.x, l.y - p.y) < 12)
  let arrastre = null

  lienzo.onpointerdown = (e) => {
    if (e.button === 2) return
    const p = punto(e)
    const i = tocada(p)
    recordar()
    if (i >= 0) elegida = i
    else estado.luces.push({ ...p, ...TIPOS[tipo] }), (elegida = estado.luces.length - 1)
    arrastre = { dx: estado.luces[elegida].x - p.x, dy: estado.luces[elegida].y - p.y }
    lienzo.setPointerCapture(e.pointerId)
    sincronizar()
    panel()
  }
  lienzo.onpointermove = (e) => {
    raton = punto(e)
    if (!arrastre) return
    const l = estado.luces[elegida]
    l.x = Math.max(0, Math.min(ancho, raton.x + arrastre.dx))
    l.y = Math.max(0, Math.min(alto, raton.y + arrastre.dy))
    sincronizar()
  }
  lienzo.onpointerup = () => (arrastre = null)
  lienzo.onpointerleave = () => (raton = null)
  lienzo.oncontextmenu = (e) => {
    e.preventDefault()
    const i = tocada(punto(e))
    if (i >= 0) borrar(i)
  }
}

function borrar(i) {
  recordar()
  estado.luces.splice(i, 1)
  elegida = -1
  sincronizar()
  panel()
}

addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea')) return
  if ((e.key === 'Delete' || e.key === 'Backspace') && elegida >= 0) e.preventDefault(), borrar(elegida)
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') e.preventDefault(), deshacer()
})

// ─── Paneles ─────────────────────────────────────────────────────────────

const DESLIZADORES = ['radio', 'intensidad', 'parpadeo']

function panel() {
  $('oscuridad').value = estado.ambiente.oscuridad
  $('v-oscuridad').textContent = estado.ambiente.oscuridad
  $('color-oscuridad').value = estado.ambiente.color
  const l = estado.luces[elegida]
  $('eleccion').hidden = !l
  $('sin-eleccion').hidden = !!l
  if (!l) return
  for (const k of DESLIZADORES) ($(k).value = l[k]), ($('v-' + k).textContent = l[k])
  $('con-color').checked = !!l.color
  $('color').value = l.color ?? '#ffffff'
  $('color').disabled = !l.color
}

for (const k of DESLIZADORES) {
  $(k).addEventListener('pointerdown', recordar)
  $(k).oninput = (e) => {
    estado.luces[elegida][k] = +e.target.value
    $('v-' + k).textContent = e.target.value
    sincronizar()
  }
}
$('con-color').onchange = (e) => {
  recordar()
  estado.luces[elegida].color = e.target.checked ? $('color').value : null
  sincronizar()
  panel()
}
$('color').addEventListener('focusin', recordar)
$('color').oninput = (e) => ((estado.luces[elegida].color = e.target.value), sincronizar())
$('borrar').onclick = () => borrar(elegida)

$('oscuridad').addEventListener('pointerdown', recordar)
$('oscuridad').oninput = (e) => {
  estado.ambiente.oscuridad = +e.target.value
  $('v-oscuridad').textContent = e.target.value
  sincronizar()
}
// El color de la oscuridad es opción del plugin: hay que volver a montar el motor
$('color-oscuridad').addEventListener('focusin', recordar)
$('color-oscuridad').onchange = (e) => ((estado.ambiente.color = e.target.value), guardar(), montar())

$('tipos').innerHTML = Object.keys(TIPOS).map((t) => `<button data-t="${t}">${t}</button>`).join('')
$('tipos').onclick = (e) => {
  const t = e.target.dataset.t
  if (!t) return
  tipo = t
  for (const b of $('tipos').children) b.classList.toggle('activa', b.dataset.t === t)
  // Con una luz elegida, el tipo también se le aplica a ella
  if (elegida >= 0) {
    recordar()
    Object.assign(estado.luces[elegida], TIPOS[t])
    sincronizar()
    panel()
  }
}

const elegirMapa = (origen) => {
  if (origen === 'editor' && !mapaDelEditor()) {
    $('mapa-editor').textContent = 'No hay mapa guardado'
    return setTimeout(() => ($('mapa-editor').textContent = 'Del editor'), 1500)
  }
  recordar()
  estado.origen = origen
  $('mapa-muestra').classList.toggle('activa', origen === 'muestra')
  $('mapa-editor').classList.toggle('activa', origen === 'editor')
  guardar()
  montar()
}
$('mapa-muestra').onclick = () => elegirMapa('muestra')
$('mapa-editor').onclick = () => elegirMapa('editor')
$('antorcha').onclick = (e) => {
  conAntorcha = !conAntorcha
  e.target.classList.toggle('activa', conAntorcha)
  sincronizar()
}
$('marcas').onclick = (e) => e.target.classList.toggle('activa', (conMarcas = !conMarcas))
$('vaciar').onclick = () => {
  recordar()
  estado.luces = []
  elegida = -1
  sincronizar()
  panel()
}

// ─── Código ──────────────────────────────────────────────────────────────

const redondo = (l) => ({ x: l.x, y: l.y, radio: l.radio, intensidad: l.intensidad, color: l.color, parpadeo: l.parpadeo })

function codigo() {
  return `export const AMBIENTE = ${JSON.stringify(estado.ambiente)}

export const LUCES = [
${estado.luces.map((l) => '  ' + JSON.stringify(redondo(l))).join(',\n')}
]

// Uso:
//   plugins: [mapa(), luces({ oscuridad: AMBIENTE.oscuridad, color: AMBIENTE.color })]
//   en la escena:
//   for (const { x, y, ...luz } of LUCES) m.mundo.crear({ pos: { x, y }, luz })
`
}

$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  const texto = $('codigo').value
  try {
    const lista = JSON.parse(texto.match(/LUCES\s*=\s*(\[[\s\S]*?\n?\])/)?.[1] ?? texto)
    if (!Array.isArray(lista)) throw 0
    const ambiente = texto.match(/AMBIENTE\s*=\s*(\{[^\n]*\})/)?.[1]
    recordar()
    estado.luces = lista.map((l) => ({ ...TIPOS.blanca, ...l }))
    elegida = -1
    if (ambiente) {
      estado.ambiente = { ...estado.ambiente, ...JSON.parse(ambiente) }
      guardar()
      montar()
    } else sincronizar()
    panel()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

$(`mapa-${estado.origen}`).classList.add('activa')
$('tipos').firstElementChild.classList.add('activa')
montar()
panel()
