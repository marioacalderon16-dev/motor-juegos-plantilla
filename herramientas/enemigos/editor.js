/**
 * juegos/enemigos/editor.js — diseñador de enemigos
 *
 * Tipos de enemigo con patrulla, visión, reacción, memoria, caza y disparo, probados en una
 * mazmorra generada con el héroe a mano. Se mueven con el mismo moverEnemigo que se exporta.
 */

import { crearMotor } from '@motor'
import { mapa, cenital } from '@motor/plugins'
import { TIPO, moverEnemigo } from './comportamiento.js'
import { generarMazmorra } from '../mazmorras/generador.js'
import fuente from './comportamiento.js?raw'

const GUARDADO = 'disenador-enemigos'
const TAM = 32
const $ = (id) => document.getElementById(id)
const copia = (x) => JSON.parse(JSON.stringify(x))
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const MUESTRA = {
  guardia: { ...TIPO },
  torreta: { ...TIPO, color: '#a855f7', patrulla: 'quieto', velocidad: 0, velocidadCaza: 0, vision: 300, angulo: 60, reaccion: 0.6, memoria: 1, disparo: { cadencia: 1.5, velocidad: 300, alcance: 300 } },
  arquero: { ...TIPO, color: '#16a34a', patrulla: 'deambular', velocidad: 50, velocidadCaza: 90, caza: 'mantener', distancia: 170, disparo: { cadencia: 0.8, velocidad: 240, alcance: 260 } },
  cobarde: { ...TIPO, color: '#eab308', tam: 18, patrulla: 'deambular', velocidad: 70, velocidadCaza: 150, angulo: 160, reaccion: 0.1, memoria: 1, caza: 'huir' },
  murcielago: { ...TIPO, color: '#64748b', tam: 16, patrulla: 'deambular', velocidad: 110, velocidadCaza: 160, vision: 140, angulo: 360, oido: 0, reaccion: 0, memoria: 0.6 },
}

const CAMPOS = [
  ['Cuerpo', [['color', 'color'], ['tam', 10, 40, 1, 'Tamaño']]],
  ['Patrulla', [['patrulla', ['quieto', 'ronda', 'deambular']], ['velocidad', 0, 250, 5, 'Velocidad']]],
  ['Sentidos', [['vision', 0, 500, 10, 'Alcance'], ['angulo', 10, 360, 5, 'Ángulo (°)'], ['oido', 0, 200, 5, 'Oído'], ['reaccion', 0, 2, 0.05, 'Reacción (s)'], ['memoria', 0, 8, 0.1, 'Memoria (s)']]],
  ['Caza', [['caza', ['perseguir', 'mantener', 'huir', 'ninguna']], ['velocidadCaza', 0, 300, 5, 'Velocidad'], ['distancia', 40, 400, 10, 'Distancia']]],
  ['Disparo', [['disparo.cadencia', 0, 5, 0.1, 'Por segundo'], ['disparo.velocidad', 60, 600, 10, 'Velocidad'], ['disparo.alcance', 40, 600, 10, 'Alcance']]],
]
const leer = (t, k) => k.split('.').reduce((o, p) => o?.[p], t)
const poner = (t, k, v) => {
  const partes = k.split('.')
  const ultimo = partes.pop()
  partes.reduce((o, p) => (o[p] ??= {}), t)[ultimo] = v
}

const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null')
let tipos = guardado?.tipos ?? copia(MUESTRA)
let elegido = guardado?.elegido in tipos ? guardado.elegido : Object.keys(tipos)[0]
let semilla = 'enemigos'

function guardar() {
  localStorage.setItem(GUARDADO, JSON.stringify({ tipos, elegido }))
  $('codigo').value = codigo()
}

// ─── Panel ───────────────────────────────────────────────────────────────

function dibujarTipos() {
  $('tipos').innerHTML = Object.entries(tipos)
    .map(([n, t]) => `<div data-n="${escapar(n)}" class="${n === elegido ? 'elegido' : ''}"><i style="background:${t.color}"></i>${escapar(n)}</div>`)
    .join('')
  $('nombre').value = elegido
}
$('tipos').onclick = (ev) => {
  const fila = ev.target.closest('[data-n]')
  if (!fila) return
  elegido = fila.dataset.n
  todo()
  if (poblar() === 'uno') reiniciar()
}
$('nombre').onchange = (ev) => {
  const nuevo = ev.target.value.trim()
  if (!nuevo || nuevo in tipos) return (ev.target.value = elegido)
  tipos = Object.fromEntries(Object.entries(tipos).map(([n, t]) => [n === elegido ? nuevo : n, t]))
  elegido = nuevo
  todo()
  reiniciar()
}
const libre = (base) => {
  let n = base
  for (let i = 2; n in tipos; i++) n = base + i
  return n
}
$('nuevo').onclick = () => ((elegido = libre('enemigo')), (tipos[elegido] = copia(TIPO)), todo(), reiniciar())
$('duplicar').onclick = () => {
  const n = libre(elegido)
  tipos[n] = copia(tipos[elegido])
  elegido = n
  todo()
  reiniciar()
}
$('borrar').onclick = () => {
  if (Object.keys(tipos).length < 2) return
  delete tipos[elegido]
  elegido = Object.keys(tipos)[0]
  todo()
  reiniciar()
}

function dibujarParametros() {
  const t = tipos[elegido]
  $('parametros').innerHTML = CAMPOS.map(
    ([grupo, lista]) =>
      `<h2>${grupo}</h2>` +
      lista
        .map(([k, a, max, paso, nombre]) => {
          const v = leer(t, k)
          if (a === 'color') return `<div class="control"><span>Color</span><input type="color" data-k="${k}" value="${v}" /></div>`
          if (Array.isArray(a)) return `<div class="control"><span>Modo</span><select data-k="${k}">${a.map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`
          return `<div class="control"><span>${nombre}</span><input type="range" data-k="${k}" min="${a}" max="${max}" step="${paso}" value="${v}" /><output>${v}</output></div>`
        })
        .join(''),
  ).join('')
}
$('parametros').oninput = (ev) => {
  const k = ev.target.dataset.k
  if (!k) return
  const v = ev.target.type === 'range' ? +ev.target.value : ev.target.value
  poner(tipos[elegido], k, v)
  if (ev.target.type === 'range') ev.target.nextElementSibling.textContent = v
  if (k === 'color') dibujarTipos()
  guardar()
}
function todo() {
  dibujarTipos()
  dibujarParametros()
  guardar()
}

const poblar = () => document.querySelector('[name=poblar]:checked').value
for (const r of document.querySelectorAll('[name=poblar]')) r.onchange = () => reiniciar()
$('reiniciar').onclick = () => reiniciar()
$('otraArena').onclick = () => ((semilla = Math.random().toString(36).slice(2, 7)), reiniciar())

// ─── Código ──────────────────────────────────────────────────────────────

function codigo() {
  return `export const ENEMIGOS = {
${Object.entries(tipos).map(([n, t]) => `  ${/^\w+$/.test(n) ? n : JSON.stringify(n)}: ${JSON.stringify(t)},`).join('\n')}
}

// Uso: un enemigo { tipo: 'enemigo', clase: 'guardia', pos, vel: { x: 0, y: 0 }, caja: { ancho: 24, alto: 24 } }
//   const bala = moverEnemigo(e, ENEMIGOS[e.clase], { objetivo: heroe.pos, mapa: m.mapa.peek(), dt })

// ─── comportamiento.js ───
${fuente}`
}
$('copiar').onclick = async () => {
  await navigator.clipboard.writeText($('codigo').value)
  $('copiar').textContent = '¡Copiado!'
  setTimeout(() => ($('copiar').textContent = 'Copiar código'), 1200)
}
$('importar').onclick = () => {
  try {
    const cuerpo = $('codigo').value.match(/ENEMIGOS\s*=\s*\{([\s\S]*?)\n\}/)[1]
    const leidos = Object.fromEntries(
      cuerpo
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => {
          const [, n, json] = l.match(/^\s*("?[^:"]+"?):\s*(\{.*\}),?\s*$/)
          return [n.replace(/"/g, ''), { ...copia(TIPO), ...JSON.parse(json) }]
        }),
    )
    if (!Object.keys(leidos).length) throw 0
    tipos = leidos
    elegido = Object.keys(tipos)[0]
    todo()
    reiniciar()
  } catch {
    $('importar').textContent = 'No se pudo leer'
    setTimeout(() => ($('importar').textContent = 'Importar'), 1500)
  }
}

// ─── Arena ───────────────────────────────────────────────────────────────

let motor = null
let golpes = 0

function reiniciar() {
  motor?.destruir()
  const lienzo = document.createElement('canvas')
  lienzo.id = 'vista'
  $('vista').replaceWith(lienzo)
  const { filas } = generarMazmorra({ semilla, ancho: 30, alto: 20, salas: 7, tamMin: 4, tamMax: 8, enemigos: 2, cofres: 0, antorchas: 0 })
  golpes = 0
  motor = crearMotor({
    canvas: lienzo,
    ancho: filas[0].length * TAM,
    alto: filas.length * TAM,
    fondo: '#0c0a09',
    teclaPausa: null,
    plugins: [mapa(), cenital()],
    inicial: 'arena',
    escenas: { arena },
  })
  function arena(m) {
    m.sinPausa()
    m.alPulsar('KeyR', reiniciar)
    const nombres = Object.keys(tipos)
    let n = 0
    const clase = () => (poblar() === 'uno' ? elegido : nombres[n++ % nombres.length])
    let heroe = null
    m.cargarMapa(filas, {
      tam: TAM,
      solidos: '#',
      colores: { '#': '#57534e', '.': '#1c1917', '@': '#1c1917', E: '#1c1917' },
      leyenda: {
        '@': (pos) => (heroe = m.mundo.crear({ tipo: 'heroe', pos, vel: { x: 0, y: 0 }, caja: { ancho: 20, alto: 20 }, control: { x: 150, y: 150 }, radio: 10, apariencia: { forma: 'circulo', color: '#38bdf8' } })),
        E: (pos) => {
          const c = clase()
          m.mundo.crear({ tipo: 'enemigo', clase: c, pos, vel: { x: 0, y: 0 }, caja: { ancho: tipos[c].tam, alto: tipos[c].tam } })
        },
      },
    })
    let invulnerable = 0
    const golpe = () => {
      if (invulnerable > 0) return
      golpes++
      invulnerable = 1
    }

    m.cadaPaso((dt) => {
      const mp = m.mapa.peek()
      invulnerable -= dt
      // Héroe invisible: los enemigos «miran» a un punto inalcanzable
      const objetivo = $('invisible').checked ? { x: -1e5, y: -1e5 } : heroe.pos
      for (const e of m.mundo.todas('enemigo')) {
        const t = tipos[e.clase]
        if (!t) continue
        e.caja.ancho = e.caja.alto = t.tam
        const bala = moverEnemigo(e, t, { objetivo, mapa: mp, dt })
        if (bala) m.mundo.crear({ tipo: 'bala', ...bala, radio: 3, apariencia: { forma: 'circulo', color: t.color } })
        if (!$('invisible').checked && Math.abs(e.pos.x - heroe.pos.x) < (t.tam + 20) / 2 && Math.abs(e.pos.y - heroe.pos.y) < (t.tam + 20) / 2) golpe()
      }
      for (const b of m.mundo.todas('bala')) {
        if (mp.esSolida(Math.floor(b.pos.x / TAM), Math.floor(b.pos.y / TAM))) m.mundo.eliminar(b)
        else if (Math.hypot(b.pos.x - heroe.pos.x, b.pos.y - heroe.pos.y) < 12) (golpe(), m.mundo.eliminar(b))
      }
      const enemigos = m.mundo.todas('enemigo')
      const cuenta = (estado) => enemigos.filter((e) => e.estado === estado).length
      $('medidas').textContent = `Golpes recibidos: ${golpes} · patrulla ${cuenta('patrulla')} · alerta ${cuenta('alerta')} · caza ${cuenta('caza')} · busca ${cuenta('busca')}`
    })

    const COLOR = { patrulla: '148, 163, 184', alerta: '250, 204, 21', caza: '239, 68, 68', busca: '56, 189, 248' }
    m.dibujar(
      () => {
        const { ctx } = m.lienzo
        for (const e of m.mundo.todas('enemigo')) {
          const t = tipos[e.clase]
          if (!t) continue
          if ($('conos').checked && t.vision > 0) {
            const medio = ((t.angulo / 2) * Math.PI) / 180
            ctx.fillStyle = `rgba(${COLOR[e.estado ?? 'patrulla']}, 0.18)`
            // El cono se corta donde los rayos chocan con un muro
            const mp = m.mapa.peek()
            const rayos = Math.max(6, Math.ceil(t.angulo / 6))
            ctx.beginPath()
            ctx.moveTo(e.pos.x, e.pos.y)
            for (let i = 0; i <= rayos; i++) {
              const a = (e.rumbo ?? 0) - medio + (2 * medio * i) / rayos
              let d = 0
              while (d < t.vision && !mp.esSolida(Math.floor((e.pos.x + Math.cos(a) * d) / TAM), Math.floor((e.pos.y + Math.sin(a) * d) / TAM))) d += 4
              ctx.lineTo(e.pos.x + Math.cos(a) * d, e.pos.y + Math.sin(a) * d)
            }
            ctx.closePath()
            ctx.fill()
            if (t.oido > 0) m.lienzo.circulo(e.pos.x, e.pos.y, t.oido, `rgba(${COLOR[e.estado ?? 'patrulla']}, 0.08)`)
          }
          if ($('rutas').checked && e.ruta?.length) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)'
            ctx.setLineDash([3, 3])
            ctx.beginPath()
            ctx.moveTo(e.pos.x, e.pos.y)
            for (const [c, f] of e.ruta) ctx.lineTo(c * TAM + TAM / 2, f * TAM + TAM / 2)
            ctx.stroke()
            ctx.setLineDash([])
          }
        }
      },
      { capa: 'mundo' },
    )
    m.dibujar(
      () => {
        const l = m.lienzo
        for (const e of m.mundo.todas('enemigo')) {
          const t = tipos[e.clase]
          if (!t) continue
          const r = t.tam / 2
          l.rect(e.pos.x - r, e.pos.y - r, t.tam, t.tam, t.color)
          const a = e.rumbo ?? 0
          l.circulo(e.pos.x + Math.cos(a) * r * 0.55, e.pos.y + Math.sin(a) * r * 0.55, Math.max(2, r * 0.25), '#fef2f2')
          const marca = { alerta: '!', busca: '?' }[e.estado]
          if (marca) l.texto(marca, e.pos.x, e.pos.y - r - 4, { tamano: 14, alinear: 'center', color: `rgb(${COLOR[e.estado]})` })
        }
        if (invulnerable > 0 && Math.floor(invulnerable * 10) % 2) l.circulo(heroe.pos.x, heroe.pos.y, 13, '#ffffff88')
      },
      { capa: 'mundo' },
    )
  }
}

todo()
reiniciar()
