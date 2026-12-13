/**
 * juegos/camara/editor.js — editor de cámara
 *
 * Ajusta el plugin «camara» (suavizado, zona muerta, anticipación, desplazamiento, límites y
 * sacudidas) y pruébalo al momento en un mundo más grande que la pantalla.
 */

import { crearMotor } from '@motor'
import { mapa, cenital, camara } from '@motor/plugins'
import { AJUSTES_CAMARA } from '../../motor/plugins/camara.js'
import { generarMazmorra } from '../mazmorras/generador.js'

const GUARDADO = 'editor-camara'
const [TAM, ANCHO, ALTO] = [32, 640, 360]
const $ = (id) => document.getElementById(id)
const copia = (x) => structuredClone(x)

const CONTROLES = [
  ['Seguimiento', [['suavizado', 0, 30, 0.5, 'Suavizado']]],
  ['Zona muerta', [['zonaMuerta.ancho', 0, 400, 10, 'Ancho'], ['zonaMuerta.alto', 0, 300, 10, 'Alto']]],
  ['Anticipación', [['anticipacion', 0, 1, 0.05, 'Segundos'], ['maxAnticipacion', 0, 300, 10, 'Máximo (px)']]],
  ['Desplazamiento', [['desplazamiento.x', -150, 150, 5, 'X'], ['desplazamiento.y', -150, 150, 5, 'Y']]],
  ['Sacudida', [['sacudidaMax', 0, 60, 1, 'Máxima (px)'], ['recuperacion', 0.2, 5, 0.1, 'Se calma (/s)']]],
]
const ESTILOS = {
  rígida: { ...copia(AJUSTES_CAMARA), suavizado: 0 },
  suave: { ...copia(AJUSTES_CAMARA), suavizado: 4 },
  'zona muerta': { ...copia(AJUSTES_CAMARA), suavizado: 10, zonaMuerta: { ancho: 160, alto: 100 } },
  anticipación: { ...copia(AJUSTES_CAMARA), suavizado: 6, anticipacion: 0.45, maxAnticipacion: 140 },
  cinematográfica: { ...copia(AJUSTES_CAMARA), suavizado: 1.5, zonaMuerta: { ancho: 60, alto: 40 }, anticipacion: 0.6, maxAnticipacion: 180 },
}
const leer = (o, k) => k.split('.').reduce((x, p) => x?.[p], o)
const poner = (o, k, v) => {
  const partes = k.split('.')
  const ultimo = partes.pop()
  partes.reduce((x, p) => (x[p] ??= {}), o)[ultimo] = v
}

let ajustes = { ...copia(AJUSTES_CAMARA), ...JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') }
let cam = null

$('controles').innerHTML =
  CONTROLES.map(
    ([grupo, lista]) =>
      `<h2>${grupo}</h2>` + lista.map(([k, min, max, paso, nombre]) => `<div class="control"><label for="${k}">${nombre}</label><input id="${k}" type="range" min="${min}" max="${max}" step="${paso}" /><output id="v-${k}"></output></div>`).join(''),
  ).join('') + '<h2>Límites</h2><label><input type="checkbox" id="limites" /> No enseñar nada fuera del mundo</label>'
for (const [, lista] of CONTROLES) for (const [k] of lista) $(k).oninput = (e) => (poner(ajustes, k, +e.target.value), cambio())
$('limites').onchange = (e) => ((ajustes.limites = e.target.checked), cambio())
$('estilos').innerHTML = Object.keys(ESTILOS).map((n) => `<button data-n="${n}">${n}</button>`).join('')
$('estilos').onclick = (e) => e.target.dataset.n && ((ajustes = copia(ESTILOS[e.target.dataset.n])), cambio())
for (const b of document.querySelectorAll('[data-trauma]')) b.onclick = () => cam?.sacudir(+b.dataset.trauma)
$('carrera').oninput = (e) => ($('v-carrera').textContent = e.target.value)

function cambio() {
  localStorage.setItem(GUARDADO, JSON.stringify(ajustes))
  for (const [, lista] of CONTROLES) for (const [k] of lista) ($(k).value = leer(ajustes, k)), ($('v-' + k).textContent = leer(ajustes, k))
  $('limites').checked = ajustes.limites
  if (cam) Object.assign(cam.ajustes, copia(ajustes))
  $('codigo').value = `export const CAMARA = ${JSON.stringify(ajustes, null, 2).replace(/"(\w+)":/g, '$1:')}

// Uso, con el plugin camara (motor/plugins/camara.js):
//   crearMotor({ …, plugins: [camara(), …] })
//   m.camara.seguir(heroe, CAMARA)
//   m.camara.sacudir(0.5)   // golpe, explosión…`
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}

// ─── Mundo de prueba ────────────────────────────────────────────────────

const { filas } = generarMazmorra({ semilla: 'camara', ancho: 64, alto: 36, salas: 16, tamMin: 5, tamMax: 12, pasillo: 2, enemigos: 0, cofres: 0, antorchas: 0 })
const [MUNDO_X, MUNDO_Y] = [filas[0].length * TAM, filas.length * TAM]

crearMotor({
  canvas: '#vista',
  ancho: ANCHO,
  alto: ALTO,
  fondo: '#020617',
  teclaPausa: null,
  plugins: [mapa(), cenital(), camara()],
  inicial: 'mundo',
  escenas: {
    mundo(m) {
      m.sinPausa()
      cam = m.camara
      let heroe = null
      // Baldosas con dibujo, para notar bien el movimiento
      m.cargarMapa(filas, {
        tam: TAM,
        solidos: '#',
        colores: { '#': '#334155', '.': '#1e293b', '@': '#1e293b' },
        leyenda: { '@': (pos) => (heroe = m.mundo.crear({ tipo: 'heroe', pos, vel: { x: 0, y: 0 }, caja: { ancho: 20, alto: 20 }, control: { x: 220, y: 220 }, radio: 10, apariencia: { forma: 'circulo', color: '#f97316' } })) },
      })
      m.dibujar(
        () => {
          const l = m.lienzo
          for (let f = 0; f < filas.length; f++) for (let c = 0; c < filas[0].length; c++) if ((c + f) % 2 === 0 && filas[f][c] !== '#') l.rect(c * TAM, f * TAM, TAM, TAM, '#ffffff06')
        },
        { capa: 'mundo' },
      )
      m.camara.seguir(heroe, copia(ajustes))
      m.alPulsar('Space', () => m.camara.sacudir(0.5))
      m.cadaPaso(() => (heroe.control.x = heroe.control.y = +$('carrera').value))

      // Ayudas en coordenadas de pantalla
      m.dibujar(
        () => {
          if (!$('ayudas').checked) return
          const l = m.lienzo
          const { ctx } = l
          const v = m.camara.vista
          const zm = ajustes.zonaMuerta
          ctx.save()
          if (zm.ancho || zm.alto) {
            ctx.strokeStyle = '#fde047aa'
            ctx.setLineDash([5, 4])
            ctx.strokeRect(ANCHO / 2 - zm.ancho / 2 + 0.5, ALTO / 2 - zm.alto / 2 + 0.5, zm.ancho, zm.alto)
            ctx.setLineDash([])
          }
          l.circulo(ANCHO / 2, ALTO / 2, 2, '#fde047')
          const { foco, punto } = m.camara.estado
          ctx.strokeStyle = '#38bdf8'
          ctx.beginPath()
          ctx.moveTo(foco.x - v.x, foco.y - v.y)
          ctx.lineTo(punto.x - v.x, punto.y - v.y)
          ctx.stroke()
          l.circulo(punto.x - v.x, punto.y - v.y, 4, '#38bdf8')
          // Minimapa
          const k = 150 / MUNDO_X
          const [mx, my, mw, mh] = [ANCHO - 150 - 10, 10, 150, MUNDO_Y * k]
          l.rect(mx, my, mw, mh, '#020617cc')
          for (let f = 0; f < filas.length; f++) for (let c = 0; c < filas[0].length; c++) if (filas[f][c] !== '#') l.rect(mx + c * TAM * k, my + f * TAM * k, TAM * k + 0.3, TAM * k + 0.3, '#334155')
          ctx.strokeStyle = '#fde047'
          ctx.strokeRect(mx + v.x * k, my + v.y * k, ANCHO * k, ALTO * k)
          l.circulo(mx + heroe.pos.x * k, my + heroe.pos.y * k, 2, '#f97316')
          const trauma = m.camara.estado.trauma
          if (trauma > 0) l.texto(`trauma ${trauma.toFixed(2)}`, 10, ALTO - 10, { tamano: 12, color: '#fca5a5' })
          ctx.restore()
        },
        { capa: 'encima' },
      )
    },
  },
})

cambio()
