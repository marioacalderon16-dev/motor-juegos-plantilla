/**
 * juegos/taller/main.js — taller de juego: una escena jugable hecha con lo que guardaste en
 * las herramientas (mapa, luces, sprite, colisiones, partículas, sonido, diálogo y cinemática).
 */

import { crearMotor } from '@motor'
import { mapa, cenital, luces, dialogos, efectos, sonido, interactuable } from '@motor/plugins'
import { pintarSprite } from '../sprites/pintar-sprite.js'
import { cajasDe, tocan, choqueDe } from '../colisiones/colisiones.js'
import { crearEmisor } from '../particulas/particulas.js'
import { conversar } from '../dialogos/conversar.js'
import { reproducirCinematica } from '../cinematicas/cinematica.js'
import { cargarFuentes } from './fuentes.js'

const TAM = 40
const VIDA = 5
const $ = (id) => document.getElementById(id)

const f = cargarFuentes()
const { paleta, filas } = f.mapa
const [ANCHO, ALTO] = [Math.max(...filas.map((fila) => fila.length)) * TAM, filas.length * TAM]
const sprite = f.sprite.datos
const cajas = f.cajas.datos
const ESCALA = Math.max(1, Math.round(32 / Math.max(sprite.ancho, sprite.alto)))
const DURACION_ATAQUE = sprite.fotogramas.length / (cajas.fps || 8)

// ─── Panel de fuentes ───────────────────────────────────────────────────

const ENLACES = { mapa: 'editor-mapas', sprite: 'sprites', cajas: 'colisiones', luces: 'luces', particulas: 'particulas', sonido: 'sonidos', dialogo: 'dialogos', cinematica: 'cinematicas' }
const NOMBRES = { mapa: 'Mapa', sprite: 'Héroe', cajas: 'Colisiones', luces: 'Luces', particulas: 'Partículas al golpear', sonido: 'Sonido al golpear', dialogo: 'Diálogo del cofre', cinematica: 'Cinemática de entrada' }
$('fuentes').innerHTML = Object.entries(NOMBRES)
  .map(([k, nombre]) => {
    const o = f[k].origen
    const extra = f[k].nombre ? ` «${f[k].nombre}»` : ''
    return `<li class="${o === 'editor' ? 'propia' : ''}"><a href="../${ENLACES[k]}/">${nombre}</a><span>${o === 'editor' ? 'tuyo' + extra : o}</span></li>`
  })
  .join('')

// ─── Mapa y entidades ───────────────────────────────────────────────────

const de = (tipo) => paleta.filter((s) => s.tipo === tipo)
const cuenta = {}
for (const fila of filas) for (const ch of fila) cuenta[ch] = (cuenta[ch] ?? 0) + 1
const suelo = de('suelo').sort((a, b) => (cuenta[b.ch] ?? 0) - (cuenta[a.ch] ?? 0))[0]?.color ?? '#78716c'
const colores = Object.fromEntries(paleta.map((s) => [s.ch, s.tipo === 'suelo' || s.tipo === 'solido' ? s.color : suelo]))
const solidos = de('solido').map((s) => s.ch).join('')
const esEnemigo = (s) => /enemig|esquelet|monstru|malo|orco|slime/i.test(s.nombre)

function buscarSalida() {
  const inicio = de('inicio')[0]?.ch
  const entidades = de('entidad').map((s) => s.ch).join('')
  for (const vale of [(ch) => ch === inicio, (ch) => !solidos.includes(ch) && !entidades.includes(ch)])
    for (const [y, fila] of filas.entries()) for (const [x, ch] of [...fila].entries()) if (vale(ch)) return { x: x * TAM + TAM / 2, y: y * TAM + TAM / 2 }
  return { x: TAM * 1.5, y: TAM * 1.5 }
}

// ─── Escenas ────────────────────────────────────────────────────────────

function intro(m) {
  m.sinPausa()
  reproducirCinematica(m, f.cinematica.datos, { alTerminar: () => m.ir('juego', {}, { transicion: 0.6 }) })
  m.alPulsar('Escape', () => m.ir('juego', {}, { transicion: 0.4 }))
  m.dibujar(() => m.lienzo.texto('Esc: saltar', ANCHO - 12, ALTO - 12, { tamano: 12, color: '#64748b', alinear: 'right' }), { capa: 'encima' })
}

function juego(m) {
  m.mundo.vaciar()
  const marcas = {}
  let t = 0
  let vida = VIDA
  let invulnerable = 0
  let terminado = false
  const chispas = []

  const leyenda = Object.fromEntries(
    de('entidad').map((s) => [
      s.ch,
      (pos) =>
        esEnemigo(s)
          ? m.mundo.crear({ tipo: 'enemigo', pos, vel: { x: 0, y: 0 }, caja: { ancho: 26, alto: 26 }, salud: 3, apariencia: { forma: 'caja', color: s.color } })
          : m.mundo.crear({ tipo: 'objeto', nombre: s.nombre, pos, caja: { ancho: 28, alto: 28 }, bloquea: true, apariencia: { forma: 'caja', color: s.color }, interactuable: { texto: s.nombre === 'cofre' ? 'Abrir' : 'Mirar' } }),
    ]),
  )
  m.cargarMapa(filas, { tam: TAM, solidos, colores, leyenda })
  for (const { x, y, ...luz } of f.luces.luces) m.mundo.crear({ pos: { x, y }, luz })

  const heroe = m.mundo.crear({
    tipo: 'heroe',
    pos: buscarSalida(),
    vel: { x: 0, y: 0 },
    caja: choqueDe(cajas, ESCALA) ?? { ancho: 24, alto: 24 },
    control: { x: 150, y: 150 },
    luz: { radio: 130, intensidad: 0.9, color: '#fb923c', parpadeo: 0.5 },
    mira: 1,
    ataque: null, // { t, tocados }
    dibujo: (l, e) => {
      if (invulnerable > 0 && Math.floor(invulnerable * 12) % 2) return
      pintarSprite(l, sprite, e.pos.x, e.pos.y, { t: e.ataque?.t ?? 0, escala: ESCALA, voltear: e.mira < 0 })
    },
  })

  const golpear = (x, y, fuerte) => {
    const emisor = crearEmisor(f.particulas.datos, { x, y })
    emisor.activo = false
    emisor.rafaga(fuerte ? f.particulas.datos.rafaga * 2 : f.particulas.datos.rafaga)
    chispas.push(emisor)
    m.sonar(f.sonido.datos)
  }

  const atacar = () => {
    if (terminado || heroe.ataque) return
    heroe.ataque = { t: 0, tocados: new Set() }
  }
  m.alPulsar(['Space', 'KeyJ'], atacar)
  m.alPulsar('KeyE', () => {
    const cosa = m.cercano()
    if (cosa && !terminado) conversar(m, f.dialogo.datos, { estado: marcas })
  })
  m.alPulsar('KeyR', () => terminado && m.ir('juego', {}, { transicion: 0.4 }))

  const cajaDe = (e) => ({ x: e.pos.x - e.caja.ancho / 2, y: e.pos.y - e.caja.alto / 2, ancho: e.caja.ancho, alto: e.caja.alto })

  m.cadaPaso((dt) => {
    t += dt
    invulnerable = Math.max(0, invulnerable - dt)
    if (heroe.vel.x) heroe.mira = Math.sign(heroe.vel.x)
    if (terminado) heroe.vel.x = heroe.vel.y = 0

    // Ataque: las cajas de golpe del fotograma actual contra los enemigos
    if (heroe.ataque) {
      heroe.ataque.t += dt
      const golpes = cajasDe(cajas, 'golpe', { x: heroe.pos.x, y: heroe.pos.y, t: heroe.ataque.t, escala: ESCALA, voltear: heroe.mira < 0 })
      for (const e of m.mundo.todas('enemigo').filter((e) => !heroe.ataque.tocados.has(e))) {
        if (!golpes.some((g) => tocan(g, cajaDe(e)))) continue
        heroe.ataque.tocados.add(e)
        e.salud--
        const d = Math.hypot(e.pos.x - heroe.pos.x, e.pos.y - heroe.pos.y) || 1
        e.empuje = { x: ((e.pos.x - heroe.pos.x) / d) * 260, y: ((e.pos.y - heroe.pos.y) / d) * 260 }
        e.aturdido = 0.35
        golpear(e.pos.x, e.pos.y, e.salud <= 0)
        m.sacudir(e.salud <= 0 ? 6 : 3, 0.2)
        if (e.salud <= 0) m.mundo.eliminar(e)
      }
      if (heroe.ataque.t >= DURACION_ATAQUE) heroe.ataque = null
    }

    // Enemigos: persiguen al héroe si está cerca y le hacen daño al tocarlo
    const cuerpo = cajasDe(cajas, 'cuerpo', { x: heroe.pos.x, y: heroe.pos.y, t: heroe.ataque?.t ?? 0, escala: ESCALA, voltear: heroe.mira < 0 })
    const cuerpos = cuerpo.length ? cuerpo : [cajaDe(heroe)]
    const enemigos = m.mundo.todas('enemigo')
    for (const e of enemigos) {
      e.aturdido = Math.max(0, (e.aturdido ?? 0) - dt)
      const [dx, dy] = [heroe.pos.x - e.pos.x, heroe.pos.y - e.pos.y]
      const d = Math.hypot(dx, dy) || 1
      const persigue = !terminado && !e.aturdido && d < 230
      e.vel.x = persigue ? (dx / d) * 70 : 0
      e.vel.y = persigue ? (dy / d) * 70 : 0
      if (!terminado && !invulnerable && cuerpos.some((c) => tocan(c, cajaDe(e)))) {
        vida--
        invulnerable = 1
        heroe.empuje = { x: (dx / d) * 300, y: (dy / d) * 300 }
        m.destello('#dc2626', 0.25)
        m.sacudir(5, 0.25)
        if (vida <= 0) terminado = 'derrota'
      }
    }
    if (!terminado && !enemigos.length) {
      terminado = 'victoria'
      m.sonar('mejora')
      m.decir(['¡Zona despejada!', 'Pulsa R para volver a empezar.'])
    }

    for (const c of chispas) c.avanzar(dt)
    for (let i = chispas.length - 1; i >= 0; i--) if (!chispas[i].vivas.length) chispas.splice(i, 1)
  })

  // Partículas por encima de la oscuridad (brillan) y HUD
  m.dibujar(() => chispas.forEach((c) => c.dibujar(m.lienzo)), { capa: 'mundo' })
  m.dibujar(
    () => {
      const l = m.lienzo
      for (let i = 0; i < VIDA; i++) l.rect(12 + i * 18, 12, 14, 14, i < vida ? '#ef4444' : '#334155')
      const quedan = m.mundo.todas('enemigo').length
      l.texto(`Enemigos: ${quedan}`, ANCHO - 12, 24, { tamano: 14, color: '#e2e8f0', alinear: 'right' })
      if (marcas.nota) l.texto('✉ nota', ANCHO - 12, 44, { tamano: 12, color: '#fde047', alinear: 'right' })
      if (terminado === 'derrota') {
        l.rect(0, 0, ANCHO, ALTO, '#000', { opacidad: 0.6 })
        l.titulo('Has caído', ALTO / 2 - 10, { tamano: 30, color: '#f87171' })
        l.titulo('Pulsa R para volver a empezar', ALTO / 2 + 24, { tamano: 14, color: '#94a3b8' })
      }
    },
    { capa: 'encima' },
  )
}

crearMotor({
  canvas: '#juego',
  ancho: ANCHO,
  alto: ALTO,
  fondo: '#000',
  plugins: [mapa(), cenital(), luces({ oscuridad: f.luces.ambiente.oscuridad, color: f.luces.ambiente.color }), dialogos(), efectos(), sonido(), interactuable()],
  inicial: f.cinematica.datos ? 'intro' : 'juego',
  escenas: { intro, juego },
})
