/**
 * juegos/curvas/editor.js — editor de curvas de movimiento y trayectorias
 *
 * Elige o dibuja una curva (bézier), traza una ruta y mira cómo se mueve algo con ella.
 * Usa el mismo curva/crearRuta que se exporta. Se guarda solo en el navegador.
 */

import { crearMotor } from '@motor'
import { CURVAS, curva, crearRuta } from './curvas.js'
import fuente from './curvas.js?raw'

const GUARDADO = 'editor-curvas'
const [ANCHO, ALTO, ALTO_RUTA] = [640, 440, 320]
const $ = (id) => document.getElementById(id)

const INICIAL = {
  curva: 'entrada-salida',
  ruta: [[80, 240], [200, 80], [360, 200], [520, 70], [580, 250]],
  duracion: 2,
  modo: 'idaVuelta',
  cerrada: false,
  orientar: true,
}
let e = { ...INICIAL, ...JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') }
let t = 0
let ruta = crearRuta(e.ruta, { cerrada: e.cerrada })

function cambio({ reiniciar = false } = {}) {
  ruta = crearRuta(e.ruta, { cerrada: e.cerrada })
  if (reiniciar) t = 0
  localStorage.setItem(GUARDADO, JSON.stringify(e))
  $('duracion').value = e.duracion
  $('v-duracion').textContent = e.duracion
  $('modo').value = e.modo
  $('cerrada').checked = e.cerrada
  $('orientar').checked = e.orientar
  for (const b of $('curvas').children) b.classList.toggle('activa', b.dataset.n === (Array.isArray(e.curva) ? 'bézier' : e.curva))
  $('bezier').textContent = Array.isArray(e.curva) ? `cubic-bezier(${e.curva.join(', ')})` : `curva '${e.curva}'`
  $('codigo').value = codigo()
}

// ─── Panel ───────────────────────────────────────────────────────────────

$('curvas').innerHTML = [...Object.keys(CURVAS), 'bézier'].map((n) => `<button data-n="${n}">${n}</button>`).join('')
$('curvas').onclick = (ev) => {
  const n = ev.target.dataset.n
  if (!n) return
  e.curva = n === 'bézier' ? (Array.isArray(e.curva) ? e.curva : [0.3, -0.3, 0.6, 1.3]) : n
  cambio({ reiniciar: true })
}
$('duracion').oninput = (ev) => ((e.duracion = +ev.target.value), cambio())
$('modo').onchange = (ev) => ((e.modo = ev.target.value), cambio({ reiniciar: true }))
$('cerrada').onchange = (ev) => ((e.cerrada = ev.target.checked), cambio())
$('orientar').onchange = (ev) => ((e.orientar = ev.target.checked), cambio())
$('repetir').onclick = () => (t = 0)
$('vaciar').onclick = () => ((e.ruta = []), cambio({ reiniciar: true }))

function codigo() {
  const def = Array.isArray(e.curva) ? JSON.stringify(e.curva) : `'${e.curva}'`
  return `export const CURVA = ${def}
export const RUTA = ${JSON.stringify(e.ruta)}

// Mover una entidad por la ruta:
//   recorrer(m, e, { ruta: crearRuta(RUTA, { cerrada: ${e.cerrada} }), curva: CURVA, duracion: ${e.duracion}, modo: '${e.modo}', orientar: ${e.orientar} })
// Solo la curva (p. ej. para una escala o un fundido): const f = curva(CURVA); f(progreso)

// ─── curvas.js ───
${fuente}`
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}

// Progreso 0..1 según el modo (como recorrer)
const progreso = () => {
  const k = t / e.duracion
  if (e.modo === 'una') return Math.min(1, k % 1.5) // se queda quieta un rato al final y repite
  if (e.modo === 'idaVuelta') return 1 - Math.abs(1 - (k % 2))
  return k % 1
}

// ─── Gráfica de la curva ────────────────────────────────────────────────

const grafica = $('grafica')
const g = grafica.getContext('2d')
// Valor 0..1 en x de 60 a 460; en y, 1 arriba (130) y 0 abajo (390): cabe de -0.5 a 1.5
const gx = (x) => 60 + x * 400
const gy = (v) => 390 - v * 260
const desde = (px, py) => ({ x: (px - 60) / 400, v: (390 - py) / 260 })

function dibujarGrafica() {
  const f = curva(e.curva)
  g.clearRect(0, 0, 520, 520)
  g.fillStyle = '#111a2e'
  g.fillRect(gx(0), gy(1), 400, 260)
  g.strokeStyle = '#1e293b'
  for (let i = 0; i <= 4; i++) {
    g.beginPath()
    g.moveTo(gx(i / 4), gy(-0.5))
    g.lineTo(gx(i / 4), gy(1.5))
    g.moveTo(gx(0) - 40, gy(i / 4))
    g.lineTo(gx(1) + 40, gy(i / 4))
    g.stroke()
  }
  g.fillStyle = '#475569'
  g.font = '18px system-ui'
  g.fillText('0', gx(0) - 24, gy(0) + 6)
  g.fillText('1', gx(0) - 24, gy(1) + 6)
  g.fillText('tiempo →', gx(1) - 80, gy(-0.5) - 10)
  if ($('comparar').checked) {
    g.strokeStyle = '#334155'
    g.beginPath()
    g.moveTo(gx(0), gy(0))
    g.lineTo(gx(1), gy(1))
    g.stroke()
  }
  g.strokeStyle = '#f59e0b'
  g.lineWidth = 4
  g.beginPath()
  for (let i = 0; i <= 200; i++) g.lineTo(gx(i / 200), gy(f(i / 200)))
  g.stroke()
  g.lineWidth = 1
  if (Array.isArray(e.curva)) {
    const [x1, y1, x2, y2] = e.curva
    g.strokeStyle = '#fde04799'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(gx(0), gy(0))
    g.lineTo(gx(x1), gy(y1))
    g.moveTo(gx(1), gy(1))
    g.lineTo(gx(x2), gy(y2))
    g.stroke()
    g.lineWidth = 1
    g.fillStyle = '#fde047'
    for (const [x, y] of [[x1, y1], [x2, y2]]) g.beginPath(), g.arc(gx(x), gy(y), 10, 0, Math.PI * 2), g.fill()
  }
  const p = progreso()
  g.fillStyle = '#38bdf8'
  g.beginPath()
  g.arc(gx(p), gy(f(p)), 8, 0, Math.PI * 2)
  g.fill()
}

let asa = -1
const enGrafica = (ev) => {
  const r = grafica.getBoundingClientRect()
  return [((ev.clientX - r.left) / r.width) * 520, ((ev.clientY - r.top) / r.height) * 520]
}
grafica.onpointerdown = (ev) => {
  const [px, py] = enGrafica(ev)
  const c = Array.isArray(e.curva) ? e.curva : null
  asa = c ? [0, 1].find((i) => Math.hypot(gx(c[i * 2]) - px, gy(c[i * 2 + 1]) - py) < 22) ?? -1 : -1
  if (asa < 0 && !c) {
    // Sin bézier: el primer arrastre crea una con los controles cerca del clic
    const { x, v } = desde(px, py)
    e.curva = x < 0.5 ? [Math.max(0, Math.min(1, x)), v, 0.6, 1] : [0.4, 0, Math.max(0, Math.min(1, x)), v]
    asa = x < 0.5 ? 0 : 1
    cambio()
  }
  if (asa >= 0) grafica.setPointerCapture(ev.pointerId)
}
grafica.onpointermove = (ev) => {
  if (asa < 0) return
  const { x, v } = desde(...enGrafica(ev))
  const c = [...e.curva]
  c[asa * 2] = +Math.max(0, Math.min(1, x)).toFixed(2)
  c[asa * 2 + 1] = +Math.max(-0.5, Math.min(1.5, v)).toFixed(2)
  e.curva = c
  cambio()
}
grafica.onpointerup = () => (asa = -1)

// ─── Vista ───────────────────────────────────────────────────────────────

const motor = crearMotor({
  canvas: '#vista',
  ancho: ANCHO,
  alto: ALTO,
  fondo: '#0b1120',
  teclaPausa: null,
  inicial: 'vista',
  escenas: {
    vista(m) {
      m.sinPausa()
      m.cadaFotograma((dt) => ((t += dt), dibujarGrafica()))
      m.dibujar(() => {
        const l = m.lienzo
        const { ctx } = l
        const f = curva(e.curva)
        const p = progreso()
        // Ruta
        if (ruta.muestras.length > 1) {
          ctx.strokeStyle = '#334155'
          ctx.lineWidth = 2
          ctx.beginPath()
          for (const q of ruta.muestras) ctx.lineTo(q.x, q.y)
          ctx.stroke()
          ctx.lineWidth = 1
          // Marcas cada décima de tiempo: juntas donde va despacio
          for (let i = 0; i <= 20; i++) {
            const q = ruta.en(f(i / 20))
            l.circulo(q.x, q.y, 2, '#64748b')
          }
        }
        for (const [i, [x, y]] of e.ruta.entries()) {
          l.circulo(x, y, 7, i === arrastre ? '#fde047' : '#fde04799')
          l.texto(String(i + 1), x, y - 11, { tamano: 11, alinear: 'center', color: '#94a3b8' })
        }
        // Lo que se mueve
        if (e.ruta.length > 1) {
          if ($('comparar').checked) {
            const q = ruta.en(p)
            l.circulo(q.x, q.y, 6, '#ffffff33')
          }
          const q = ruta.en(f(p))
          ctx.save()
          ctx.translate(q.x, q.y)
          if (e.orientar) ctx.rotate(q.angulo + (e.modo === 'idaVuelta' && (t / e.duracion) % 2 > 1 ? Math.PI : 0))
          ctx.fillStyle = '#f97316'
          ctx.beginPath()
          ctx.moveTo(14, 0)
          ctx.lineTo(-10, -9)
          ctx.lineTo(-5, 0)
          ctx.lineTo(-10, 9)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        } else l.titulo('Haz clic para poner puntos de la ruta', ALTO_RUTA / 2, { tamano: 14, color: '#64748b' })

        // Carriles: la curva aplicada a otras cosas
        l.rect(0, ALTO_RUTA, ANCHO, ALTO - ALTO_RUTA, '#020617')
        const v = f(p)
        const carriles = ['posición', 'tamaño', 'opacidad', 'giro']
        for (const [i, nombre] of carriles.entries()) {
          const y = ALTO_RUTA + 14 + i * 27
          l.texto(nombre, 10, y + 4, { tamano: 11, color: '#64748b' })
          l.rect(90, y, 520, 1, '#1e293b')
          if (i === 0) {
            if ($('comparar').checked) l.circulo(100 + p * 500, y, 5, '#ffffff33')
            l.circulo(100 + v * 500, y, 7, '#f97316')
          } else if (i === 1) l.rect(350 - 4 - v * 8, y - 4 - v * 8, 8 + v * 16, 8 + v * 16, '#f97316')
          else if (i === 2) l.circulo(350, y, 9, '#f97316', { opacidad: Math.max(0, Math.min(1, v)) })
          else {
            ctx.save()
            ctx.translate(350, y)
            ctx.rotate(v * Math.PI)
            ctx.fillStyle = '#f97316'
            ctx.fillRect(-12, -3, 24, 6)
            ctx.restore()
          }
        }
      })
    },
  },
})

// ─── Editar la ruta ─────────────────────────────────────────────────────

let arrastre = -1
const lienzo = motor.lienzo.ctx.canvas
const punto = (ev) => {
  const r = lienzo.getBoundingClientRect()
  const k = Math.min(r.width / ANCHO, r.height / ALTO)
  return [Math.round((ev.clientX - r.left - (r.width - ANCHO * k) / 2) / k), Math.round((ev.clientY - r.top - (r.height - ALTO * k) / 2) / k)]
}
lienzo.oncontextmenu = (ev) => ev.preventDefault()
lienzo.onpointerdown = (ev) => {
  const [x, y] = punto(ev)
  if (y > ALTO_RUTA) return
  const i = e.ruta.findIndex(([px, py]) => Math.hypot(px - x, py - y) < 12)
  if (ev.button === 2) {
    if (i >= 0) e.ruta.splice(i, 1), cambio()
    return
  }
  if (i >= 0) arrastre = i
  else {
    // Un punto nuevo va al final de la ruta
    e.ruta.push([x, y])
    arrastre = e.ruta.length - 1
    cambio()
  }
  lienzo.setPointerCapture(ev.pointerId)
}
lienzo.onpointermove = (ev) => {
  if (arrastre < 0) return
  const [x, y] = punto(ev)
  e.ruta[arrastre] = [Math.max(0, Math.min(ANCHO, x)), Math.max(0, Math.min(ALTO_RUTA, y))]
  cambio()
}
lienzo.onpointerup = () => (arrastre = -1)

cambio()
