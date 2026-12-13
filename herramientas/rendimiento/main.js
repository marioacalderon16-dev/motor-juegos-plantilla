/**
 * juegos/rendimiento/main.js — pruebas de rendimiento del motor
 *
 * Carga el motor con entidades, sprites, partículas y luces (con o sin mapa y sombras) y mide
 * el tiempo de cada fotograma. «Buscar el límite» sube una carga hasta que baja de 50 fps.
 */

import { crearMotor } from '@motor'
import { mapa, luces } from '@motor/plugins'
import { pintarSprite } from '../sprites/pintar-sprite.js'
import { caballero } from '../colisiones/muestra.js'
import { crearEmisor } from '../particulas/particulas.js'

const [ANCHO, ALTO, TAM] = [800, 480, 40]
const $ = (id) => document.getElementById(id)
const azar = (a, b) => a + Math.random() * (b - a)
const SPRITE = caballero()
const COLORES = ['#f87171', '#fbbf24', '#4ade80', '#38bdf8', '#a78bfa', '#f472b6']
const LUCES = ['#fb923c', '#fde68a', '#a78bfa', '#38bdf8', '#4ade80']

const CARGAS = {
  entidades: { nombre: 'Entidades', max: 20000, paso: 100 },
  sprites: { nombre: 'Sprites', max: 4000, paso: 20 },
  particulas: { nombre: 'Partículas', max: 20000, paso: 100 },
  luces: { nombre: 'Luces', max: 500, paso: 4 },
}
const carga = { entidades: 500, sprites: 50, particulas: 500, luces: 6 }

// Mapa: borde y columnas sueltas, para que las luces tengan paredes que cortar
const FILAS = Array.from({ length: ALTO / TAM }, (_, f) =>
  Array.from({ length: ANCHO / TAM }, (_, c) => (f === 0 || c === 0 || f === ALTO / TAM - 1 || c === ANCHO / TAM - 1 || (c % 4 === 2 && f % 4 === 2) ? '#' : '.')).join(''),
)

// ─── Medidas ────────────────────────────────────────────────────────────

const MUESTRAS = 240
const tiempos = [] // ms entre fotogramas
const dibujos = [] // ms de dibujo
const anotar = (lista, v) => (lista.push(v), lista.length > MUESTRAS && lista.shift())
const ultimos = (lista, n) => lista.slice(-n)
const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
const fpsMedios = (n = 60) => {
  const m = media(ultimos(tiempos, n))
  return m ? 1000 / m : 0
}
const peor = (l, p) => {
  const orden = [...l].sort((a, b) => b - a)
  return orden[Math.floor(orden.length * p)] ?? 0
}

function pintarMedidas(m, emisores) {
  const particulas = emisores.reduce((n, e) => n + e.vivas.length, 0)
  const filas = [
    ['fps (último segundo)', fpsMedios().toFixed(0)],
    ['ms por fotograma', media(ultimos(tiempos, 60)).toFixed(1)],
    ['1 % peor (ms)', peor(tiempos, 0.01).toFixed(1)],
    ['ms de dibujo', media(ultimos(dibujos, 60)).toFixed(2)],
    ['entidades en el mundo', m.mundo.entidades.peek().length.toLocaleString('es')],
    ['partículas vivas', particulas.toLocaleString('es')],
  ]
  $('cifras').innerHTML = filas.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')

  const g = $('grafica')
  const k = devicePixelRatio
  if (g.width !== g.clientWidth * k) (g.width = g.clientWidth * k), (g.height = g.clientHeight * k)
  const ctx = g.getContext('2d')
  ctx.setTransform(k, 0, 0, k, 0, 0)
  const [w, h] = [g.clientWidth, g.clientHeight]
  const escala = h / 50 // 50 ms arriba del todo
  ctx.clearRect(0, 0, w, h)
  const ancho = w / MUESTRAS
  tiempos.forEach((ms, i) => {
    ctx.fillStyle = ms > 33.4 ? '#f87171' : ms > 17.5 ? '#fbbf24' : '#38bdf8'
    ctx.fillRect(i * ancho, h - Math.min(h, ms * escala), Math.max(1, ancho - 0.5), Math.min(h, ms * escala))
  })
  ctx.strokeStyle = '#4ade80'
  ctx.beginPath()
  ctx.moveTo(0, h - 16.7 * escala)
  ctx.lineTo(w, h - 16.7 * escala)
  ctx.stroke()
}

// ─── Controles ──────────────────────────────────────────────────────────

$('controles').innerHTML = Object.entries(CARGAS)
  .map(([k, { nombre, max }]) => `<div class="control"><label for="${k}">${nombre}</label><input id="${k}" type="range" min="0" max="${max}" step="1" /><output id="v-${k}"></output></div>`)
  .join('')
const mostrarCarga = () => {
  for (const k of Object.keys(CARGAS)) ($(k).value = carga[k]), ($('v-' + k).textContent = carga[k].toLocaleString('es'))
}
for (const k of Object.keys(CARGAS))
  $(k).oninput = (e) => {
    carga[k] = +e.target.value
    mostrarCarga()
    sincronizar?.()
  }
$('cero').onclick = () => {
  parar()
  for (const k of Object.keys(carga)) carga[k] = 0
  mostrarCarga()
  sincronizar?.()
}
for (const id of ['mapa', 'choques', 'sombras', 'oscuridad']) $(id).onchange = () => montar()

// ─── Buscar el límite ───────────────────────────────────────────────────

let busqueda = null
const parar = () => {
  clearInterval(busqueda?.reloj)
  busqueda = null
  for (const b of $('limites').children) b.classList.remove('activa')
}
const opciones = () => ['mapa', 'choques', 'sombras', 'oscuridad'].filter((id) => $(id).checked).join(', ') || 'sin opciones'

$('limites').innerHTML = Object.entries(CARGAS).map(([k, { nombre }]) => `<button data-k="${k}">${nombre}</button>`).join('')
$('limites').onclick = (e) => {
  const k = e.target.dataset.k
  if (!k) return
  if (busqueda?.k === k) return parar()
  parar()
  e.target.classList.add('activa')
  let bueno = 0
  carga[k] = Math.max(carga[k], CARGAS[k].paso)
  mostrarCarga()
  sincronizar()
  busqueda = {
    k,
    reloj: setInterval(() => {
      const fps = fpsMedios(60)
      if (fps >= 50 && carga[k] < CARGAS[k].max) {
        bueno = carga[k]
        carga[k] = Math.min(CARGAS[k].max, Math.ceil((carga[k] * 1.25 + CARGAS[k].paso) / CARGAS[k].paso) * CARGAS[k].paso)
      } else {
        if (fps >= 50) bueno = carga[k]
        $('resultados').insertAdjacentHTML('afterbegin', `<div title="${opciones()}"><span>${CARGAS[k].nombre}</span><b>${bueno.toLocaleString('es')}${carga[k] >= CARGAS[k].max && fps >= 50 ? '+' : ''}</b></div>`)
        carga[k] = bueno
        parar()
      }
      mostrarCarga()
      sincronizar()
    }, 1500),
  }
}

// ─── Motor ──────────────────────────────────────────────────────────────

let motor = null
let sincronizar = null

function montar() {
  motor?.destruir()
  const lienzo = document.createElement('canvas')
  lienzo.id = 'vista'
  $('vista').replaceWith(lienzo)
  tiempos.length = dibujos.length = 0
  const conMapa = $('mapa').checked
  const conLuces = $('oscuridad').checked
  motor = crearMotor({
    canvas: lienzo,
    ancho: ANCHO,
    alto: ALTO,
    fondo: '#111827',
    plugins: [mapa(), ...(conLuces ? [luces({ oscuridad: 0.8, color: '#05030a', sombras: $('sombras').checked })] : [])],
    inicial: 'prueba',
    escenas: { prueba: (m) => prueba(m, conMapa) },
  })
}

function prueba(m, conMapa) {
  m.sinPausa()
  if (conMapa) m.cargarMapa(FILAS, { tam: TAM, colores: { '#': '#334155', '.': '#1e293b' } })
  const choques = conMapa && $('choques').checked
  const grupos = { entidades: [], sprites: [], luces: [] }
  const emisores = [0.25, 0.75].map((x) =>
    crearEmisor({ ritmo: 0, rafaga: 0, vida: [0.6, 1.4], velocidad: [40, 160], angulo: -90, apertura: 360, gravedad: 60, viento: 0, friccion: 0.5, area: 60, tam: [4, 1], color: ['#fde047', '#f97316'], opacidad: [1, 0], forma: 'cuadrado', mezcla: 'suma', max: 0 }, { x: ANCHO * x, y: ALTO / 2 }),
  )

  // Un sitio libre al azar (fuera de las paredes si hay mapa)
  const sitio = () => {
    for (;;) {
      const p = { x: azar(TAM * 1.5, ANCHO - TAM * 1.5), y: azar(TAM * 1.5, ALTO - TAM * 1.5) }
      if (!conMapa || FILAS[Math.floor(p.y / TAM)][Math.floor(p.x / TAM)] !== '#') return p
    }
  }
  const dentro = conMapa ? { arriba: TAM, abajo: ALTO - TAM, izquierda: TAM, derecha: ANCHO - TAM } : {}
  // Con choques rebota contra el mapa (caja); si no, contra los límites (el núcleo). Los dos a la vez se anulan
  const rebote = (ancho, alto) => (choques ? { caja: { ancho, alto } } : { limites: dentro, rebota: true })
  const velocidad = (v) => {
    const a = azar(0, Math.PI * 2)
    return { x: Math.cos(a) * v, y: Math.sin(a) * v }
  }
  const nuevo = {
    entidades: () => m.mundo.crear({ tipo: 'bola', pos: sitio(), vel: velocidad(azar(40, 120)), radio: 3, apariencia: { forma: 'circulo', color: COLORES[Math.floor(azar(0, COLORES.length))] }, ...rebote(6, 6) }),
    sprites: () => {
      const desfase = azar(0, 2)
      return m.mundo.crear({ tipo: 'sprite', pos: sitio(), vel: velocidad(azar(30, 80)), ...rebote(20, 28), dibujo: (l, e, { t }) => pintarSprite(l, SPRITE, e.pos.x, e.pos.y, { t: t + desfase, escala: 2, voltear: e.vel.x < 0 }) })
    },
    luces: () => m.mundo.crear({ tipo: 'luz', pos: sitio(), vel: velocidad(azar(20, 60)), limites: dentro, rebota: true, luz: { radio: azar(70, 140), intensidad: 1, color: LUCES[Math.floor(azar(0, LUCES.length))], parpadeo: 0.3 } }),
  }

  sincronizar = () => {
    for (const [k, lista] of Object.entries(grupos)) {
      while (lista.length < carga[k]) lista.push(nuevo[k]())
      while (lista.length > carga[k]) m.mundo.eliminar(lista.pop())
    }
    // Las partículas se reparten entre dos emisores; viven ~1 s, así que ritmo ≈ cantidad
    for (const e of emisores) Object.assign(e.config, { ritmo: carga.particulas / 2, max: Math.ceil(carga.particulas / 2) })
  }
  sincronizar()

  // Con choques, el mapa mueve a quien tiene caja: rebota al tocar una pared
  m.cadaPaso((dt) => {
    if (choques)
      for (const lista of [grupos.entidades, grupos.sprites])
        for (const e of lista) {
          const c = e.contacto
          if (!c) continue
          if (c.izquierda || c.derecha) e.vel.x = (c.izquierda ? 1 : -1) * Math.abs(e.vel.x)
          if (c.suelo || c.techo) e.vel.y = (c.techo ? 1 : -1) * Math.abs(e.vel.y)
        }
    for (const e of emisores) e.avanzar(dt)
  })

  let inicio = 0
  m.dibujar(() => (inicio = performance.now()), { capa: 'debajo' })
  m.dibujar(() => emisores.forEach((e) => e.dibujar(m.lienzo)), { capa: 'mundo' })
  m.dibujar(() => anotar(dibujos, performance.now() - inicio), { capa: 'encima' })
  let cuenta = 0
  m.cadaFotograma((dt) => {
    if (dt > 0) anotar(tiempos, dt * 1000)
    if (++cuenta % 10 === 0) pintarMedidas(m, emisores)
  })
}

mostrarCarga()
montar()
