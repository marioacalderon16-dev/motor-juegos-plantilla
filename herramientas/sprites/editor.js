/**
 * juegos/sprites/editor.js — editor de sprites pixel-art con animación
 *
 * Cada fotograma son filas de texto (un carácter por píxel, '.' transparente) y una paleta.
 * La vista de la derecha anima el sprite en el motor con pintarSprite, la misma función
 * que se copia al juego. Todo se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { pintarSprite } from './pintar-sprite.js'
import fuentePintar from './pintar-sprite.js?raw'

const GUARDADO = 'editor-sprites'
const CLAVES = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
const VACIO = '.'
const PALETA_INICIAL = {
  0: '#000000', 1: '#1f2937', 2: '#f8fafc', 3: '#94a3b8', 4: '#dc2626', 5: '#f97316', 6: '#facc15', 7: '#16a34a',
  8: '#86efac', 9: '#2563eb', a: '#38bdf8', b: '#7c3aed', c: '#ec4899', d: '#78350f', e: '#d6a37a',
}

// ─── Estado ──────────────────────────────────────────────────────────────

const lienzoVacio = (ancho, alto) => Array.from({ length: alto }, () => Array(ancho).fill(VACIO))
const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null')
const estado = guardado ?? { ancho: 16, alto: 16, fps: 8, paleta: PALETA_INICIAL, fotogramas: [lienzoVacio(16, 16)] }
let actual = 0
let color = '2'
let herramienta = 'lapiz'
let espejo = false
let cebolla = true
let version = 0 // sube con cada cambio: la vista rehace el sprite
const deshacer = []
const rehacer = []

const copia = () => estado.fotogramas.map((f) => f.map((fila) => [...fila]))
const fotograma = () => estado.fotogramas[actual]

function recordar() {
  deshacer.push({ fotogramas: copia(), actual })
  if (deshacer.length > 100) deshacer.shift()
  rehacer.length = 0
}

function cambio() {
  version++
  localStorage.setItem(GUARDADO, JSON.stringify(estado))
  dibujarRejilla()
  dibujarFotogramas()
  $('codigo').value = generarCodigo()
  $('ancho').value = estado.ancho
  $('alto').value = estado.alto
  $('fps').value = estado.fps
  $('v-fps').textContent = estado.fps
}

// ─── Herramientas ────────────────────────────────────────────────────────

function pintar(x, y, ch) {
  const f = fotograma()
  if (f[y]?.[x] === undefined) return
  f[y][x] = ch
  if (espejo) f[y][estado.ancho - 1 - x] = ch
}

function rellenar(x, y, ch) {
  const f = fotograma()
  const original = f[y]?.[x]
  if (original === undefined || original === ch) return
  const pendientes = [[x, y]]
  while (pendientes.length) {
    const [px, py] = pendientes.pop()
    if (f[py]?.[px] !== original) continue
    f[py][px] = ch
    pendientes.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1])
  }
}

function redimensionar(ancho, alto) {
  recordar()
  estado.fotogramas = estado.fotogramas.map((f) => Array.from({ length: alto }, (_, y) => Array.from({ length: ancho }, (_, x) => f[y]?.[x] ?? VACIO)))
  Object.assign(estado, { ancho, alto })
  cambio()
}

// ─── Exportar e importar ─────────────────────────────────────────────────

/** El sprite como datos (las filas en texto y solo los colores usados). */
function datos() {
  const usados = new Set(estado.fotogramas.flat(2))
  const paleta = Object.fromEntries(Object.entries(estado.paleta).filter(([ch]) => usados.has(ch)))
  return { fps: estado.fps, paleta, fotogramas: estado.fotogramas.map((f) => f.map((fila) => fila.join(''))) }
}

function generarCodigo() {
  const d = datos()
  const fotogramas = d.fotogramas.map((f) => `    [\n${f.map((fila) => `      "${fila}"`).join(',\n')}\n    ]`).join(',\n')
  return [
    `// ${estado.ancho}×${estado.alto}, ${d.fotogramas.length} fotograma${d.fotogramas.length > 1 ? 's' : ''} a ${d.fps} fps`,
    `export const SPRITE = {\n  "fps": ${d.fps},\n  "paleta": ${JSON.stringify(d.paleta)},\n  "fotogramas": [\n${fotogramas}\n  ]\n}`,
    '',
    '// En una entidad:',
    '// dibujo: (l, e, { t }) => pintarSprite(l, SPRITE, e.pos.x, e.pos.y, { t, escala: 2 }),',
    '',
    '// La función (o impórtala de juegos/sprites/pintar-sprite.js):',
    fuentePintar.trim(),
  ].join('\n')
}

function importar(texto) {
  const trozo = texto.match(/\{[\s\S]*?"fotogramas"[\s\S]*?\]\s*\]\s*\}/)?.[0]
  let d
  try {
    d = JSON.parse(trozo)
  } catch {
    return alert('No encuentro un SPRITE válido en el cuadro')
  }
  recordar()
  estado.fps = d.fps ?? 8
  estado.fotogramas = d.fotogramas.map((f) => f.map((fila) => [...fila]))
  estado.alto = estado.fotogramas[0].length
  estado.ancho = Math.max(...estado.fotogramas[0].map((fila) => fila.length))
  // Sus colores entran en la paleta (con otra clave si esa ya tiene otro color)
  const cambios = {}
  for (const [ch, c] of Object.entries(d.paleta)) {
    if (!estado.paleta[ch] || estado.paleta[ch] === c) estado.paleta[ch] = c
    else estado.paleta[(cambios[ch] = claveLibre())] = c
  }
  if (Object.keys(cambios).length) estado.fotogramas = estado.fotogramas.map((f) => f.map((fila) => fila.map((ch) => cambios[ch] ?? ch)))
  actual = 0
  dibujarPaleta()
  cambio()
}

const claveLibre = () => [...CLAVES].find((ch) => !estado.paleta[ch])

/** Canvas con los fotogramas en fila (uno solo si `soloActual`). */
function canvasDe(fotogramas) {
  const c = document.createElement('canvas')
  c.width = estado.ancho * fotogramas.length
  c.height = estado.alto
  const ctx = c.getContext('2d')
  fotogramas.forEach((f, i) =>
    f.forEach((fila, y) =>
      fila.forEach((ch, x) => {
        if (!estado.paleta[ch]) return
        ctx.fillStyle = estado.paleta[ch]
        ctx.fillRect(i * estado.ancho + x, y, 1, 1)
      }),
    ),
  )
  return c
}

function descargar(canvas, nombre) {
  canvas.toBlob((blob) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = nombre
    a.click()
    URL.revokeObjectURL(a.href)
  })
}

// ─── Interfaz ────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id)
const rejilla = $('rejilla')
const ctx = rejilla.getContext('2d')
const zoom = () => Math.max(6, Math.floor(Math.min(520 / estado.ancho, 440 / estado.alto)))

function dibujarRejilla() {
  const z = zoom()
  const escala = devicePixelRatio || 1
  rejilla.width = estado.ancho * z * escala
  rejilla.height = estado.alto * z * escala
  rejilla.style.width = `${estado.ancho * z}px`
  rejilla.style.height = `${estado.alto * z}px`
  ctx.setTransform(escala, 0, 0, escala, 0, 0)
  const pintarCapa = (f, opacidad) => {
    ctx.globalAlpha = opacidad
    f.forEach((fila, y) =>
      fila.forEach((ch, x) => {
        if (!estado.paleta[ch]) return
        ctx.fillStyle = estado.paleta[ch]
        ctx.fillRect(x * z, y * z, z, z)
      }),
    )
    ctx.globalAlpha = 1
  }
  if (cebolla && actual > 0) pintarCapa(estado.fotogramas[actual - 1], 0.25)
  pintarCapa(fotograma(), 1)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)'
  ctx.beginPath()
  for (let x = 0; x <= estado.ancho; x++) ctx.moveTo(x * z + 0.5, 0), ctx.lineTo(x * z + 0.5, estado.alto * z)
  for (let y = 0; y <= estado.alto; y++) ctx.moveTo(0, y * z + 0.5), ctx.lineTo(estado.ancho * z, y * z + 0.5)
  ctx.stroke()
  if (espejo) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.6)'
    ctx.fillRect((estado.ancho * z) / 2 - 1, 0, 2, estado.alto * z)
  }
}

function dibujarFotogramas() {
  $('fotogramas').replaceChildren(
    ...estado.fotogramas.map((f, i) => {
      const c = canvasDe([f])
      c.className = `fotograma${i === actual ? ' activa' : ''}`
      c.title = `Fotograma ${i + 1}`
      c.onclick = () => irA(i)
      return c
    }),
  )
}

function dibujarPaleta() {
  const borrar = document.createElement('button')
  borrar.className = `color transparente${color === VACIO ? ' activa' : ''}`
  borrar.title = 'Transparente'
  borrar.onclick = () => elegirColor(VACIO)
  $('paleta').replaceChildren(
    borrar,
    ...Object.entries(estado.paleta).map(([ch, c]) => {
      const b = document.createElement('button')
      b.className = `color${ch === color ? ' activa' : ''}`
      b.style.background = c
      b.title = `${c} (doble clic para cambiarlo)`
      b.onclick = () => elegirColor(ch)
      b.ondblclick = () => {
        const selector = Object.assign(document.createElement('input'), { type: 'color', value: c })
        selector.oninput = () => ((estado.paleta[ch] = selector.value), dibujarPaleta(), cambio())
        selector.click()
      }
      return b
    }),
  )
}

function elegirColor(ch) {
  color = ch
  if (herramienta === 'borrador' || herramienta === 'cuentagotas') elegirHerramienta('lapiz')
  dibujarPaleta()
}

function elegirHerramienta(nombre) {
  herramienta = nombre
  for (const b of document.querySelectorAll('[data-herramienta]')) b.classList.toggle('activa', b.dataset.herramienta === nombre)
}

function irA(i) {
  actual = Math.max(0, Math.min(estado.fotogramas.length - 1, i))
  dibujarRejilla()
  dibujarFotogramas()
}

// Ratón sobre la rejilla
let pintando = null
const pixelDe = (ev) => {
  const r = rejilla.getBoundingClientRect()
  return { x: Math.floor(((ev.clientX - r.left) / r.width) * estado.ancho), y: Math.floor(((ev.clientY - r.top) / r.height) * estado.alto) }
}
rejilla.addEventListener('contextmenu', (ev) => ev.preventDefault())
rejilla.addEventListener('pointerdown', (ev) => {
  rejilla.setPointerCapture(ev.pointerId)
  const { x, y } = pixelDe(ev)
  if (herramienta === 'cuentagotas') return elegirColor(fotograma()[y]?.[x] ?? color)
  const ch = ev.button === 2 || herramienta === 'borrador' ? VACIO : color
  recordar()
  if (herramienta === 'relleno') rellenar(x, y, ch)
  else (pintar(x, y, ch), (pintando = ch))
  cambio()
})
rejilla.addEventListener('pointermove', (ev) => {
  if (pintando === null) return
  const { x, y } = pixelDe(ev)
  pintar(x, y, pintando)
  dibujarRejilla()
})
rejilla.addEventListener('pointerup', () => {
  if (pintando !== null) cambio()
  pintando = null
})

// Botones
document.querySelectorAll('[data-herramienta]').forEach((b) => (b.onclick = () => elegirHerramienta(b.dataset.herramienta)))
$('espejo').onchange = () => ((espejo = $('espejo').checked), dibujarRejilla())
$('cebolla').onchange = () => ((cebolla = $('cebolla').checked), dibujarRejilla())
$('anadir-color').onclick = () => {
  const ch = claveLibre()
  if (!ch) return
  estado.paleta[ch] = $('nuevo-color').value
  elegirColor(ch)
  cambio()
}
$('ancho').onchange = () => redimensionar(Math.max(4, Math.min(64, +$('ancho').value)), estado.alto)
$('alto').onchange = () => redimensionar(estado.ancho, Math.max(4, Math.min(64, +$('alto').value)))
$('voltear-h').onclick = () => (recordar(), fotograma().forEach((fila) => fila.reverse()), cambio())
$('limpiar').onclick = () => (recordar(), (estado.fotogramas[actual] = lienzoVacio(estado.ancho, estado.alto)), cambio())
$('nuevo-fotograma').onclick = () => (recordar(), estado.fotogramas.splice(actual + 1, 0, lienzoVacio(estado.ancho, estado.alto)), actual++, cambio())
$('duplicar').onclick = () => (recordar(), estado.fotogramas.splice(actual + 1, 0, fotograma().map((fila) => [...fila])), actual++, cambio())
$('borrar-fotograma').onclick = () => {
  if (estado.fotogramas.length === 1) return
  recordar()
  estado.fotogramas.splice(actual, 1)
  actual = Math.min(actual, estado.fotogramas.length - 1)
  cambio()
}
const mover = (paso) => {
  const destino = actual + paso
  if (destino < 0 || destino >= estado.fotogramas.length) return
  recordar()
  const f = estado.fotogramas
  ;[f[actual], f[destino]] = [f[destino], f[actual]]
  actual = destino
  cambio()
}
$('mover-izq').onclick = () => mover(-1)
$('mover-der').onclick = () => mover(1)
$('fps').oninput = () => ((estado.fps = +$('fps').value), ($('v-fps').textContent = estado.fps), cambio())
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('png').onclick = () => descargar(canvasDe([fotograma()]), `sprite-${actual + 1}.png`)
$('hoja').onclick = () => descargar(canvasDe(estado.fotogramas), 'sprite-hoja.png')
$('importar').onclick = () => importar($('codigo').value)

// Teclado
const ATAJOS = { KeyB: 'lapiz', KeyE: 'borrador', KeyG: 'relleno', KeyI: 'cuentagotas' }
addEventListener('keydown', (ev) => {
  if (ev.target.matches('input:not([type=checkbox]):not([type=range]), textarea')) return
  const ctrl = ev.ctrlKey || ev.metaKey
  const [desde, hacia] = ev.code === 'KeyZ' && !ev.shiftKey ? [deshacer, rehacer] : [rehacer, deshacer]
  if (ctrl && (ev.code === 'KeyZ' || ev.code === 'KeyY')) {
    ev.preventDefault()
    if (!desde.length) return
    hacia.push({ fotogramas: copia(), actual })
    const foto = desde.pop()
    estado.fotogramas = foto.fotogramas
    estado.alto = foto.fotogramas[0].length
    estado.ancho = foto.fotogramas[0][0].length
    actual = Math.min(foto.actual, foto.fotogramas.length - 1)
    return cambio()
  }
  if (ctrl) return
  if (ATAJOS[ev.code]) elegirHerramienta(ATAJOS[ev.code])
  if (ev.code === 'KeyM') ($('espejo').checked = espejo = !espejo), dibujarRejilla()
  if (ev.code === 'KeyO') ($('cebolla').checked = cebolla = !cebolla), dibujarRejilla()
  if (ev.code === 'ArrowLeft') irA(actual - 1)
  if (ev.code === 'ArrowRight') irA(actual + 1)
})

// ─── Vista animada en el motor ───────────────────────────────────────────

const FONDOS = ['#0b1120', '#e2e8f0', '#14532d']
let fondoVista = 0
$('fondo-vista').onclick = () => (fondoVista = (fondoVista + 1) % FONDOS.length)

crearMotor({
  canvas: '#vista',
  ancho: 240,
  alto: 240,
  fondo: '#000',
  teclaPausa: null,
  inicial: 'vista',
  escenas: {
    vista(m) {
      let sprite = null
      let hecho = -1
      let t = 0
      m.cadaFotograma((dt) => (t += dt))
      m.dibujar(() => {
        if (hecho !== version) (sprite = datos()), (hecho = version) // objeto nuevo: pintarSprite rehace su caché
        m.lienzo.rect(0, 0, 240, 240, FONDOS[fondoVista])
        const escala = Math.max(1, Math.floor(200 / Math.max(estado.ancho, estado.alto)))
        pintarSprite(m.lienzo, sprite, 120, 120, { t, escala })
      })
    },
  },
})

elegirHerramienta('lapiz')
dibujarPaleta()
cambio()
