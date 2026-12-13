/**
 * juegos/controles/main.js — banco de pruebas de controles de plataformas
 *
 * Ajusta CONTROL con deslizadores y pruébalo al momento en un nivel con huecos, plataformas
 * y salientes. Se mueve con el mismo moverPlataformero que se exporta. Se guarda en el navegador.
 */

import { crearMotor } from '@motor'
import { mapa } from '@motor/plugins'
import { CONTROL, moverPlataformero } from './plataformero.js'
import fuente from './plataformero.js?raw'

const GUARDADO = 'banco-controles'
const TAM = 32
const $ = (id) => document.getElementById(id)

const NIVEL = [
  '##########################',
  '#........................#',
  '#........................#',
  '#..................====..#',
  '#.............##.........#',
  '#......====..............#',
  '#.......................##',
  '#..##..........#####.....#',
  '#.............#..........#',
  '#..........#.............#',
  '#.@......###.......#.....#',
  '####..#######..###########',
]
const [ANCHO, ALTO] = [NIVEL[0].length * TAM, NIVEL.length * TAM]
const fila = NIVEL.findIndex((f) => f.includes('@'))
const INICIO = { x: NIVEL[fila].indexOf('@') * TAM + TAM / 2, y: fila * TAM + TAM / 2 }

const GRUPOS = {
  Correr: [
    ['velocidad', 40, 600, 5, 'Velocidad'],
    ['aceleracion', 100, 8000, 50, 'Aceleración'],
    ['frenado', 100, 8000, 50, 'Frenado'],
  ],
  'En el aire': [
    ['aceleracionAire', 0, 8000, 50, 'Aceleración'],
    ['frenadoAire', 0, 8000, 50, 'Frenado'],
  ],
  Salto: [
    ['altura', 8, 300, 1, 'Altura (px)'],
    ['gravedad', 200, 5000, 25, 'Gravedad'],
    ['gravedadCaida', 1, 4, 0.05, 'Gravedad al caer ×'],
    ['caidaMax', 100, 2000, 10, 'Caída máx.'],
    ['corteSalto', 0.05, 1, 0.05, 'Corte al soltar'],
    ['saltosExtra', 0, 3, 1, 'Saltos en el aire'],
  ],
  Margen: [
    ['coyote', 0, 0.3, 0.01, 'Coyote (s)'],
    ['buffer', 0, 0.3, 0.01, 'Buffer (s)'],
  ],
}
const CLAVES = Object.values(GRUPOS).flat()

const ESTILOS = {
  clásico: CONTROL,
  ágil: { ...CONTROL, velocidad: 280, aceleracion: 5000, frenado: 6000, aceleracionAire: 4000, frenadoAire: 3000, gravedad: 2200, gravedadCaida: 1.8, altura: 88, corteSalto: 0.35, coyote: 0.12, buffer: 0.15, caidaMax: 900 },
  flotante: { ...CONTROL, velocidad: 180, aceleracion: 900, frenado: 900, aceleracionAire: 700, frenadoAire: 200, gravedad: 700, gravedadCaida: 1, altura: 110, corteSalto: 0.7, caidaMax: 300, saltosExtra: 1 },
  pesado: { ...CONTROL, velocidad: 160, aceleracion: 600, frenado: 1200, aceleracionAire: 300, frenadoAire: 100, gravedad: 2600, gravedadCaida: 2, altura: 70, corteSalto: 0.8, coyote: 0.05, buffer: 0.05, caidaMax: 1200 },
  hielo: { ...CONTROL, aceleracion: 400, frenado: 150, aceleracionAire: 400, frenadoAire: 150 },
}

let c = { ...CONTROL, ...JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') }

function cambio() {
  localStorage.setItem(GUARDADO, JSON.stringify(c))
  for (const [k] of CLAVES) ($(k).value = c[k]), ($('v-' + k).textContent = +(+c[k]).toFixed(2))
  $('codigo').value = `export const CONTROL = ${JSON.stringify(c, null, 2).replace(/"(\w+)":/g, '$1:')}\n\n// Uso: m.cadaPaso((dt) => moverPlataformero(heroe, CONTROL, { x: m.ejeX.peek(), salto: m.pulsada('Space', 'ArrowUp', 'KeyW') }, dt))\n// heroe necesita pos, vel y caja (plugin mapa)\n\n// ─── plataformero.js ───\n${fuente}`
  medir()
}

// ─── Controles ──────────────────────────────────────────────────────────

$('controles').innerHTML = Object.entries(GRUPOS)
  .map(
    ([grupo, lista]) =>
      `<h2>${grupo}</h2>` +
      lista.map(([k, min, max, paso, nombre]) => `<div class="control"><label for="${k}">${nombre}</label><input id="${k}" type="range" min="${min}" max="${max}" step="${paso}" /><output id="v-${k}"></output></div>`).join(''),
  )
  .join('')
for (const [k] of CLAVES) $(k).oninput = (e) => ((c[k] = +e.target.value), cambio())

$('estilos').innerHTML = Object.keys(ESTILOS).map((n) => `<button data-n="${n}">${n}</button>`).join('')
$('estilos').onclick = (e) => e.target.dataset.n && ((c = { ...ESTILOS[e.target.dataset.n] }), cambio())

$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  try {
    const bloque = $('codigo').value.match(/CONTROL\s*=\s*(\{[\s\S]*?\n\})/)[1]
    const leido = JSON.parse(bloque.replace(/(\w+):/g, '"$1":').replace(/,(\s*\})/g, '$1'))
    c = { ...CONTROL, ...Object.fromEntries(CLAVES.filter(([k]) => typeof leido[k] === 'number').map(([k]) => [k, leido[k]])) }
    cambio()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Simulación del salto (sin choques) para medirlo y dibujarlo ────────

function simular(soltarEn = Infinity) {
  const e = { pos: { x: 0, y: 0 }, vel: { x: c.velocidad, y: 0 }, contacto: { suelo: true } }
  const dt = 1 / 240
  const puntos = [{ x: 0, y: 0 }]
  let t = 0
  let cima = 0
  for (; t < 4; t += dt) {
    moverPlataformero(e, c, { x: 1, salto: t < soltarEn }, dt)
    e.contacto.suelo = false
    e.pos.x += e.vel.x * dt
    e.pos.y += e.vel.y * dt
    cima = Math.min(cima, e.pos.y)
    puntos.push({ x: e.pos.x, y: e.pos.y })
    if (e.pos.y >= 0 && t > dt) break
  }
  return { puntos, tiempo: t, distancia: e.pos.x, altura: -cima }
}

let prevision = []
function medir() {
  const largo = simular()
  const corto = simular(1 / 60)
  prevision = largo.puntos.filter((_, i) => i % 6 === 0)
  const filas = [
    ['Salto completo: altura', `${largo.altura.toFixed(0)} px`],
    ['… en casillas', (largo.altura / TAM).toFixed(1)],
    ['… distancia a tope', `${largo.distancia.toFixed(0)} px`],
    ['… tiempo en el aire', `${largo.tiempo.toFixed(2)} s`],
    ['Toque corto: altura', `${corto.altura.toFixed(0)} px`],
    ['Tiempo hasta tope de velocidad', `${(c.velocidad / c.aceleracion).toFixed(2)} s`],
    ['Tiempo en frenar', `${(c.velocidad / c.frenado).toFixed(2)} s`],
  ]
  $('cifras').innerHTML = filas.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')
}

// ─── Nivel ──────────────────────────────────────────────────────────────

crearMotor({
  canvas: '#vista',
  ancho: ANCHO,
  alto: ALTO,
  fondo: '#0b1120',
  plugins: [mapa()],
  inicial: 'nivel',
  escenas: {
    nivel(m) {
      m.cargarMapa(NIVEL, { tam: TAM, colores: { '#': '#334155', '=': '#a16207', '.': '#0b1120', '@': '#0b1120' } })
      const heroe = m.mundo.crear({ tipo: 'heroe', pos: { ...INICIO }, vel: { x: 0, y: 0 }, caja: { ancho: 20, alto: 28 }, mira: 1 })
      const estela = []
      let aterrizaje = 0
      let enSuelo = false
      const volver = () => Object.assign(heroe, { pos: { ...INICIO }, vel: { x: 0, y: 0 }, plataformero: null })
      m.alPulsar('KeyR', volver)

      m.cadaPaso((dt) => {
        moverPlataformero(heroe, c, { x: m.ejeX.peek(), salto: m.pulsada('Space', 'ArrowUp', 'KeyW') }, dt)
        const suelo = !!heroe.contacto?.suelo
        if (suelo && !enSuelo) aterrizaje = 0.12
        enSuelo = suelo
        aterrizaje = Math.max(0, aterrizaje - dt)
        if (heroe.pos.y > ALTO + 60) volver()
        estela.push({ x: heroe.pos.x, y: heroe.pos.y, suelo })
        if (estela.length > 180) estela.shift()
      })

      m.dibujar(
        () => {
          const l = m.lienzo
          if ($('estela').checked) for (const [i, p] of estela.entries()) if (i % 3 === 0) l.circulo(p.x, p.y + 14, 1.5, p.suelo ? '#47556980' : '#38bdf8aa')
          if ($('prevision').checked && enSuelo) {
            const pie = heroe.pos.y + 14
            for (const p of prevision) l.circulo(heroe.pos.x + p.x * heroe.mira, pie + p.y, 1.5, '#fde04799')
          }
        },
        { capa: 'mundo' },
      )
      // El héroe: se aplasta un poco al aterrizar y se estira al subir rápido
      heroe.dibujo = (l, e) => {
        const estirar = aterrizaje > 0 ? -0.2 : Math.min(0.2, Math.abs(e.vel.y) / 3000)
        const [w, h] = [20 * (1 - estirar), 28 * (1 + estirar)]
        const pie = e.pos.y + 14
        l.rect(e.pos.x - w / 2, pie - h, w, h, '#f97316')
        l.rect(e.pos.x + (e.mira > 0 ? 2 : -6), pie - h + 6, 4, 4, '#0f172a')
      }
      m.dibujar(() => {
        const s = heroe.plataformero
        const texto = `vel ${heroe.vel.x.toFixed(0)}, ${heroe.vel.y.toFixed(0)}  ·  ${enSuelo ? 'suelo' : 'aire'}${s?.coyote > 0 && !enSuelo ? ' (coyote)' : ''}`
        m.lienzo.texto(texto, 12, ALTO - 10, { tamano: 12, color: '#94a3b8' })
      }, { capa: 'encima' })
    },
  },
})

cambio()
