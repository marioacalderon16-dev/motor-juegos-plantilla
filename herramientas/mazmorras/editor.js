/**
 * juegos/mazmorras/editor.js — generador de mazmorras con semilla
 *
 * Ajusta las opciones, mira el resultado con sus antorchas y guárdalo para el editor de mapas,
 * el diseñador de luces y el taller de juego.
 */

import { crearMotor } from '@motor'
import { mapa, luces } from '@motor/plugins'
import { OPCIONES, generarMazmorra } from './generador.js'
import fuente from './generador.js?raw'

const GUARDADO = 'generador-mazmorras'
const TAM = 40
const AMBIENTE = { oscuridad: 0.85, color: '#06040c' }
const ANTORCHA = { radio: 110, intensidad: 0.95, color: '#fb923c', parpadeo: 0.6 }
const PALETA = [
  { ch: '#', nombre: 'muro', color: '#44403c', tipo: 'solido' },
  { ch: '.', nombre: 'suelo', color: '#78716c', tipo: 'suelo' },
  { ch: '@', nombre: 'inicio', color: '#38bdf8', tipo: 'inicio' },
  { ch: 'C', nombre: 'cofre', color: '#b45309', tipo: 'entidad' },
  { ch: 'E', nombre: 'enemigo', color: '#dc2626', tipo: 'entidad' },
]
const $ = (id) => document.getElementById(id)

const CONTROLES = [
  ['Tamaño', [['ancho', 16, 64, 1, 'Ancho'], ['alto', 12, 48, 1, 'Alto']]],
  ['Salas', [['salas', 2, 30, 1, 'Salas'], ['tamMin', 3, 10, 1, 'Mín.'], ['tamMax', 3, 16, 1, 'Máx.'], ['pasillo', 1, 3, 1, 'Pasillo']]],
  ['Contenido', [['enemigos', 0, 6, 1, 'Enemigos/sala'], ['cofres', 0, 12, 1, 'Cofres'], ['antorchas', 0, 4, 1, 'Antorchas/sala']]],
]

let o = { ...OPCIONES, ...JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') }
let generada = null

$('opciones').innerHTML = CONTROLES.map(
  ([grupo, lista]) =>
    `<h2>${grupo}</h2>` + lista.map(([k, min, max, paso, nombre]) => `<div class="control"><label for="${k}">${nombre}</label><input id="${k}" type="range" min="${min}" max="${max}" step="${paso}" /><output id="v-${k}"></output></div>`).join(''),
).join('')
for (const [, lista] of CONTROLES) for (const [k] of lista) $(k).oninput = (e) => ((o[k] = +e.target.value), generar())
$('semilla').oninput = (e) => ((o.semilla = e.target.value), generar())
$('otra').onclick = () => ((o.semilla = Math.random().toString(36).slice(2, 8)), generar())
$('conLuces').onchange = () => montar()

function generar() {
  if (o.tamMax < o.tamMin) o.tamMax = o.tamMin
  localStorage.setItem(GUARDADO, JSON.stringify(o))
  $('semilla').value = o.semilla
  for (const [, lista] of CONTROLES) for (const [k] of lista) ($(k).value = o[k]), ($('v-' + k).textContent = o[k])
  generada = generarMazmorra(o)
  const cuenta = (ch) => generada.filas.join('').split(ch).length - 1
  $('resumen').textContent = `${generada.salas} salas · ${cuenta('E')} enemigos · ${cuenta('C')} cofres · ${generada.antorchas.length} antorchas`
  $('codigo').value = codigo()
  $('aviso').textContent = ''
  montar()
}

// ─── Vista ───────────────────────────────────────────────────────────────

let motor = null
function montar() {
  motor?.destruir()
  const lienzo = document.createElement('canvas')
  lienzo.id = 'vista'
  $('vista').replaceWith(lienzo)
  const { filas, antorchas } = generada
  const conLuces = $('conLuces').checked
  const suelo = PALETA[1].color
  motor = crearMotor({
    canvas: lienzo,
    ancho: filas[0].length * TAM,
    alto: filas.length * TAM,
    fondo: '#0c0a09',
    teclaPausa: null,
    plugins: [mapa(), ...(conLuces ? [luces(AMBIENTE)] : [])],
    inicial: 'vista',
    escenas: {
      vista(m) {
        m.sinPausa()
        const marca = (color, forma) => (pos) => m.mundo.crear({ pos, radio: 11, apariencia: { forma, color } })
        m.cargarMapa(filas, {
          tam: TAM,
          solidos: '#',
          colores: { '#': PALETA[0].color, '.': suelo, '@': suelo, E: suelo, C: suelo },
          leyenda: { '@': marca('#38bdf8', 'circulo'), E: marca('#dc2626', 'caja'), C: marca('#b45309', 'caja') },
        })
        for (const a of antorchas) m.mundo.crear({ pos: { x: a.x * TAM + TAM / 2, y: a.y * TAM + TAM / 2 }, luz: ANTORCHA, radio: 4, apariencia: { forma: 'circulo', color: '#fdba74' } })
      },
    },
  })
}

// ─── Guardar y código ───────────────────────────────────────────────────

$('guardar').onclick = () => {
  const hayMapa = localStorage.getItem('editor-mapas') || localStorage.getItem('disenador-luces')
  if (hayMapa && !confirm('Se sustituirán el mapa del editor de mapas y las luces del diseñador de luces. ¿Seguir?')) return
  localStorage.setItem('editor-mapas', JSON.stringify({ paleta: PALETA, celdas: generada.filas.map((f) => [...f]) }))
  const luzEn = (a) => ({ x: a.x * TAM + TAM / 2, y: a.y * TAM + TAM / 2, ...ANTORCHA })
  localStorage.setItem('disenador-luces', JSON.stringify({ ambiente: AMBIENTE, luces: generada.antorchas.map(luzEn), origen: 'editor' }))
  $('aviso').textContent = 'Guardada.'
}

function codigo() {
  return `// Semilla «${o.semilla}»: # muro, . suelo, @ inicio, E enemigo, C cofre (casillas de ${TAM} px)
export const MAZMORRA = [
${generada.filas.map((f) => `  '${f}',`).join('\n')}
]
export const ANTORCHAS = ${JSON.stringify(generada.antorchas)}

// O generarla en el juego: generarMazmorra(${JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k, v]) => OPCIONES[k] !== v || k === 'semilla')))})

// ─── generador.js ───
${fuente}`
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}

generar()
