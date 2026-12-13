/**
 * juegos/sonidos/main.js — diseñador de efectos de sonido para el plugin «sonido»
 *
 * Suena con el propio plugin (m.sonar acepta el efecto como objeto), así que lo que oyes
 * aquí es exactamente lo que sonará en el juego. Los guardados se quedan en el navegador.
 */

import { crearMotor } from '@motor'
import { sonido } from '@motor/plugins'
import { EFECTOS } from '../../motor/plugins/sonido.js'

const GUARDADO = 'disenador-sonidos'
const ONDAS = { square: 'Cuadrada', sawtooth: 'Sierra', triangle: 'Triángulo', sine: 'Seno', ruido: 'Ruido' }
const F_MIN = 30
const F_MAX = 5000

// ─── Estado ──────────────────────────────────────────────────────────────

let actual = { ...EFECTOS.disparo }
const mios = JSON.parse(localStorage.getItem(GUARDADO) ?? '{}')
let sonandoDesde = null // performance.now() del último disparo, para la línea de reproducción

const azar = (a, b) => a + Math.random() * (b - a)
const elegirUno = (lista) => lista[Math.floor(Math.random() * lista.length)]
const redondear = (e) => ({
  onda: e.onda,
  frecuencia: e.frecuencia.map((f) => Math.round(Math.min(F_MAX, Math.max(F_MIN, f)))),
  duracion: +Math.min(1.5, Math.max(0.02, e.duracion)).toFixed(2),
  volumen: +Math.min(0.6, Math.max(0.02, e.volumen)).toFixed(2),
})

// Recetas al azar por tipo de sonido (como los generadores clásicos de efectos retro)
const GENERADORES = {
  disparo: () => ({ onda: elegirUno(['square', 'sawtooth']), frecuencia: [azar(600, 1400), azar(100, 300)], duracion: azar(0.05, 0.15), volumen: azar(0.12, 0.2) }),
  laser: () => ({ onda: 'sawtooth', frecuencia: [azar(1000, 2200), azar(150, 400)], duracion: azar(0.1, 0.2), volumen: azar(0.1, 0.16) }),
  salto: () => ({ onda: 'square', frecuencia: [azar(200, 400), azar(500, 900)], duracion: azar(0.1, 0.2), volumen: azar(0.1, 0.16) }),
  moneda: () => {
    const f = azar(800, 1100)
    return { onda: elegirUno(['square', 'triangle']), frecuencia: [f, f * azar(1.3, 1.6)], duracion: azar(0.08, 0.15), volumen: azar(0.1, 0.16) }
  },
  golpe: () => ({ onda: 'ruido', frecuencia: [azar(400, 900), azar(80, 200)], duracion: azar(0.08, 0.2), volumen: azar(0.3, 0.4) }),
  explosion: () => ({ onda: 'ruido', frecuencia: [azar(800, 2000), azar(50, 120)], duracion: azar(0.3, 0.8), volumen: azar(0.4, 0.55) }),
  mejora: () => ({ onda: elegirUno(['triangle', 'sine']), frecuencia: [azar(300, 500), azar(1200, 2000)], duracion: azar(0.25, 0.5), volumen: azar(0.2, 0.28) }),
  pitido: () => {
    const f = azar(500, 900)
    return { onda: 'triangle', frecuencia: [f, f * azar(1.2, 1.6)], duracion: azar(0.04, 0.1), volumen: azar(0.12, 0.18) }
  },
}
const aleatorio = () => ({
  onda: elegirUno(Object.keys(ONDAS)),
  frecuencia: [F_MIN * (F_MAX / F_MIN) ** Math.random(), F_MIN * (F_MAX / F_MIN) ** Math.random()],
  duracion: azar(0.04, 0.8),
  volumen: azar(0.1, 0.3),
})
const mutar = (e) => ({
  ...e,
  frecuencia: e.frecuencia.map((f) => f * azar(0.85, 1.15)),
  duracion: e.duracion * azar(0.85, 1.15),
  volumen: e.volumen * azar(0.9, 1.1),
})

// ─── Motor: suena con el plugin y dibuja la forma del sonido ─────────────

const motor = crearMotor({
  canvas: '#lienzo',
  ancho: 640,
  alto: 220,
  fondo: '#000',
  teclaPausa: null,
  plugins: [sonido({ teclaSilencio: null })],
  inicial: 'diseno',
  escenas: { diseno: (m) => m.dibujar(() => dibujar(m.lienzo)) },
})

async function sonar() {
  const audio = motor.audio?.contexto
  if (audio && audio.state !== 'running') await audio.resume()
  motor.sonar(actual)
  sonandoDesde = performance.now()
}

const xDeFrecuencia = (f, alto) => alto - (Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)) * alto

function dibujar(l) {
  const { ancho, alto, ctx } = l
  const { onda, frecuencia: [desde, hasta], duracion, volumen } = actual
  const medio = alto / 2
  const amplitud = (k) => (volumen / 0.6) * (alto * 0.45) * Math.pow(0.001 / volumen, k) // caída exponencial como la del plugin
  const frecuenciaEn = (k) => desde * Math.pow(hasta / desde, k)

  // Líneas de guía: octavas
  for (let f = 55; f < F_MAX; f *= 2) l.rect(0, xDeFrecuencia(f, alto), ancho, 1, '#0f172a')

  // Forma de onda (con la frecuencia escalada para que se vean los ciclos)
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  let fase = 0
  for (let x = 0; x <= ancho; x++) {
    const k = x / ancho
    fase += (frecuenciaEn(k) / F_MAX) * 1.6
    const p = fase % 1
    const forma = {
      sine: Math.sin(p * Math.PI * 2),
      square: p < 0.5 ? 1 : -1,
      sawtooth: p * 2 - 1,
      triangle: 1 - Math.abs(p * 4 - 2),
      ruido: Math.random() * 2 - 1,
    }[onda]
    ctx.lineTo(x, medio - forma * amplitud(k))
  }
  ctx.stroke()

  // Curva de frecuencia (escala logarítmica, de grave abajo a agudo arriba)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let x = 0; x <= ancho; x += 4) ctx.lineTo(x, xDeFrecuencia(frecuenciaEn(x / ancho), alto))
  ctx.stroke()

  // Línea de reproducción
  if (sonandoDesde !== null) {
    const k = (performance.now() - sonandoDesde) / 1000 / duracion
    if (k <= 1) l.rect(k * ancho, 0, 2, alto, '#4ade80')
    else sonandoDesde = null
  }

  l.texto(`${Math.round(desde)} Hz → ${Math.round(hasta)} Hz`, 10, 20, { tamano: 13, color: '#38bdf8' })
  l.texto(`${duracion.toFixed(2)} s`, ancho - 10, alto - 10, { tamano: 13, color: '#64748b', alinear: 'right' })
}

// ─── Interfaz ────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id)
const aDeslizador = (f) => Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)
const deDeslizador = (v) => F_MIN * (F_MAX / F_MIN) ** v

const linea = (e) => `{ onda: '${e.onda}', frecuencia: [${e.frecuencia.join(', ')}], duracion: ${e.duracion}, volumen: ${e.volumen} }`

function generarCodigo() {
  const lista = Object.keys(mios).length ? mios : { nuevo: actual }
  const efectos = Object.entries(lista)
    .map(([nombre, e]) => `    ${/^[a-z_]\w*$/i.test(nombre) ? nombre : JSON.stringify(nombre)}: ${linea(e)},`)
    .join('\n')
  const primero = Object.keys(lista)[0]
  return `// En main.js del juego:\nsonido({\n  efectos: {\n${efectos}\n  },\n})\n\n// En la escena:\n// m.sonar('${primero}')\n\n// El sonido actual:\n${linea(actual)}`
}

function mostrar() {
  const [desde, hasta] = actual.frecuencia
  $('desde').value = aDeslizador(desde)
  $('hasta').value = aDeslizador(hasta)
  $('duracion').value = actual.duracion
  $('volumen').value = actual.volumen
  $('v-desde').textContent = `${desde} Hz`
  $('v-hasta').textContent = `${hasta} Hz`
  $('v-duracion').textContent = `${actual.duracion} s`
  $('v-volumen').textContent = actual.volumen
  for (const b of $('ondas').children) b.classList.toggle('activa', b.dataset.onda === actual.onda)
  $('codigo').value = generarCodigo()
}

/** Cambia el sonido actual, lo enseña y lo hace sonar. */
function poner(efecto) {
  actual = redondear(efecto)
  mostrar()
  sonar()
}

function dibujarMios() {
  $('mios').replaceChildren(
    ...Object.entries(mios).map(([nombre, e]) => {
      const fila = document.createElement('div')
      fila.className = 'mio'
      const [cargar, copiar, borrar] = ['button', 'button', 'button'].map((t) => document.createElement(t))
      cargar.textContent = `▶ ${nombre}`
      cargar.onclick = () => (($('nombre').value = nombre), poner(e))
      copiar.textContent = 'Copiar'
      copiar.title = 'Copia solo este efecto'
      copiar.onclick = () => navigator.clipboard.writeText(`${nombre}: ${linea(e)},`)
      borrar.textContent = '✕'
      borrar.title = 'Borrar'
      borrar.onclick = () => (delete mios[nombre], guardarMios())
      fila.append(cargar, copiar, borrar)
      return fila
    }),
  )
}

function guardarMios() {
  localStorage.setItem(GUARDADO, JSON.stringify(mios))
  dibujarMios()
  mostrar()
}

const boton = (texto, alPulsar, datos = {}) => {
  const b = document.createElement('button')
  b.textContent = texto
  b.onclick = alPulsar
  Object.assign(b.dataset, datos)
  return b
}

$('generadores').append(...Object.entries(GENERADORES).map(([nombre, crear]) => boton(nombre, () => (($('nombre').value = nombre), poner(crear())))))
$('incluidos').append(...Object.entries(EFECTOS).map(([nombre, e]) => boton(nombre, () => (($('nombre').value = nombre), poner(e)))))
$('ondas').append(...Object.entries(ONDAS).map(([onda, texto]) => boton(texto, () => poner({ ...actual, onda }), { onda })))

// Los deslizadores suenan al moverlos, como mucho cada 150 ms
let ultimo = 0
const alMover = (cambiar) => () => {
  cambiar()
  actual = redondear(actual)
  mostrar()
  if (performance.now() - ultimo > 150) (ultimo = performance.now()), sonar()
}
$('desde').oninput = alMover(() => (actual.frecuencia = [deDeslizador(+$('desde').value), actual.frecuencia[1]]))
$('hasta').oninput = alMover(() => (actual.frecuencia = [actual.frecuencia[0], deDeslizador(+$('hasta').value)]))
$('duracion').oninput = alMover(() => (actual.duracion = +$('duracion').value))
$('volumen').oninput = alMover(() => (actual.volumen = +$('volumen').value))
for (const id of ['desde', 'hasta', 'duracion', 'volumen']) $(id).onchange = sonar

$('reproducir').onclick = sonar
$('aleatorio').onclick = () => poner(aleatorio())
$('mutar').onclick = () => poner(mutar(actual))
$('guardar').onclick = () => {
  const nombre = $('nombre').value.trim()
  if (!nombre) return $('nombre').focus()
  mios[nombre] = { ...actual }
  guardarMios()
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar'), 1200)
}
addEventListener('keydown', (ev) => {
  if (ev.code !== 'Space' || ev.target.matches('input:not([type=range]), textarea')) return
  ev.preventDefault()
  sonar()
})

dibujarMios()
mostrar()
