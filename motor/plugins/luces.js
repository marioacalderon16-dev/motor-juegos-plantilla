/**
 * motor/plugins/luces.js  —  plugin «luces»
 *
 * Oscuridad sobre el mundo, luces que la atraviesan (antorchas, ventanas, hogueras) y,
 * si quieres, un ciclo de día y noche.
 *
 *   luces({ oscuridad: 0, color: '#020617', ciclo: { duracion: 240, hora: 8, noche: 0.85 }, sombras: true })
 *     oscuridad   oscuridad de base, de 0 (nada) a 1 (negro); p. ej. 0.9 en una cueva
 *     color       color de la oscuridad
 *     ciclo       (opcional) un día dura `duracion` segundos de juego; empieza a la `hora`
 *                 dada y de noche oscurece hasta `noche`. Sin ciclo, no pasa el tiempo.
 *     sombras     con el plugin «mapa», las casillas sólidas cortan la luz (no atraviesa
 *                 paredes). Una luz dentro de una pared (antorcha en el muro) alumbra
 *                 desde ella hacia fuera.
 *
 *   luz: { radio: 110, intensidad: 1, color: null, parpadeo: 0 }
 *     radio       alcance en píxeles del mundo
 *     intensidad  de 0 a 1: cuánto aclara en el centro
 *     color       tiñe un poco lo que ilumina (p. ej. '#fb923c' para una antorcha)
 *     parpadeo    de 0 a 1: el radio tiembla como una llama
 *
 *   m.ambiente({ oscuridad, ciclo })   para la escena que lo llama (al montarla): su oscuridad
 *                      y su ciclo (o ciclo: null, sin ciclo); al salir de ella vuelven los de las
 *                      opciones. Así el ciclo del mundo no oscurece el título ni los menús.
 *   m.oscuridad        señal: la oscuridad de base (cámbiala al entrar en una cueva)
 *   m.hora             señal: la hora del día, de 0 a 24 (con ciclo)
 *   m.penumbra         computed: la oscuridad que hay ahora (la de base o la de la noche, la mayor)
 *   m.esDeNoche        computed: de 20:00 a 6:00 (con ciclo)
 *   m.iluminacion(pos) cuánto se ve en ese punto, de 0 (negro) a 1 (pleno día);
 *                      sirve para sigilo («si no hay luz, no te ven») o para el HUD
 *   m.alAnochecer(() => …) / m.alAmanecer(() => …)
 *
 * En 3D (@motor/tres) la oscuridad no se dibuja, pero m.iluminacion y el ciclo funcionan.
 * Guía: docs/plugins.md
 */

import { signal, computed, onCleanup } from '../senales.js'
import { crearAvisos } from '../avisos.js'

const LUZ = { radio: 110, intensidad: 1, color: null, parpadeo: 0 }
const CICLO = { duracion: 240, hora: 8, noche: 0.85 }

// 0 de día (7-19 h), 1 de noche (21-5 h) y rampas al amanecer y al anochecer
const nocheEn = (h) => (h >= 21 || h < 5 ? 1 : h < 7 ? (7 - h) / 2 : h < 19 ? 0 : (h - 19) / 2)
const nocturna = (h) => h >= 20 || h < 6

// Distancia que recorre un rayo desde (ox, oy) en la dirección (dx, dy) hasta chocar con una
// casilla sólida (o `max`). Recorre la rejilla casilla a casilla (DDA). La casilla de salida
// no cuenta (una antorcha en el muro alumbra hacia fuera), pero cualquier otra pared corta,
// también las pegadas a ella. Entra un poco en el muro para que su cara se vea iluminada.
function rayo(mapa, ox, oy, dx, dy, max) {
  const { tam } = mapa
  let c = Math.floor(ox / tam)
  let f = Math.floor(oy / tam)
  const pasoC = dx > 0 ? 1 : -1
  const pasoF = dy > 0 ? 1 : -1
  const deltaX = dx ? Math.abs(tam / dx) : Infinity
  const deltaY = dy ? Math.abs(tam / dy) : Infinity
  let siguienteX = dx > 0 ? ((c + 1) * tam - ox) / dx : dx < 0 ? (c * tam - ox) / dx : Infinity
  let siguienteY = dy > 0 ? ((f + 1) * tam - oy) / dy : dy < 0 ? (f * tam - oy) / dy : Infinity
  for (;;) {
    let t
    if (siguienteX < siguienteY) (t = siguienteX), (siguienteX += deltaX), (c += pasoC)
    else (t = siguienteY), (siguienteY += deltaY), (f += pasoF)
    if (t >= max) return max
    if (mapa.esSolida(c, f)) return Math.min(max, t + tam * 0.3)
  }
}

// Contorno de lo que alcanza una luz: un punto por rayo, en coordenadas del mundo
function zonaIluminada(mapa, x, y, r) {
  const n = Math.min(360, Math.max(72, Math.round(r * 1.2)))
  const puntos = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const [dx, dy] = [Math.cos(a), Math.sin(a)]
    const d = rayo(mapa, x, y, dx, dy, r)
    puntos[i * 2] = x + dx * d
    puntos[i * 2 + 1] = y + dy * d
  }
  return puntos
}
const trazar = (c, puntos, ox = 0, oy = 0) => {
  c.beginPath()
  for (let i = 0; i < puntos.length; i += 2) c.lineTo(puntos[i] - ox, puntos[i + 1] - oy)
  c.closePath()
}

export const luces = ({ oscuridad: base = 0, color = '#020617', ciclo = null, sombras = true } = {}) => ({
  nombre: 'luces',
  instalar({ motor, sistema, contexto }) {
    const { mundo, lienzo } = motor
    const focos = mundo.consulta('luz', 'pos')
    const avisos = crearAvisos(['alAnochecer', 'alAmanecer'], contexto)
    const conDefecto = (ci) => ci && { ...CICLO, ...ci }
    // El mapa (si hay plugin «mapa» y uno cargado) contra el que se recortan las luces
    const mapaActual = () => (sombras ? motor.mapa?.peek() : null)
    const inicial = conDefecto(ciclo)

    const oscuridad = signal(base)
    const cicloActual = signal(inicial)
    const hora = signal(inicial ? inicial.hora : 12)
    const penumbra = computed(() => {
      const c = cicloActual()
      return Math.max(oscuridad(), c ? c.noche * nocheEn(hora()) : 0)
    })
    const esDeNoche = computed(() => !!cicloActual() && nocturna(hora()))

    const ambiente = ({ oscuridad: o, ciclo: ci } = {}) => {
      if (o !== undefined) oscuridad.set(o)
      if (ci !== undefined) {
        cicloActual.set(conDefecto(ci))
        hora.set(ci ? (ci.hora ?? CICLO.hora) : 12)
      }
      onCleanup(() => {
        oscuridad.set(base)
        cicloActual.set(inicial)
        hora.set(inicial ? inicial.hora : 12)
      })
    }

    let t = 0 // tiempo propio, para el parpadeo
    sistema('despues', (dt) => {
      t += dt
      const c = cicloActual.peek()
      if (!c) return
      const antes = nocturna(hora.peek())
      hora.set((hora.peek() + (dt * 24) / c.duracion) % 24)
      const ahora = nocturna(hora.peek())
      if (ahora !== antes) avisos.avisar(ahora ? 'alAnochecer' : 'alAmanecer')
    })

    const iluminacion = (pos) => {
      let luz = 0
      for (const e of focos.peek()) {
        const l = { ...LUZ, ...e.luz }
        const d = Math.hypot(e.pos.x - pos.x, e.pos.y - pos.y)
        if (d >= l.radio) continue
        const mapa = mapaActual()
        if (mapa && d > 0 && rayo(mapa, e.pos.x, e.pos.y, (pos.x - e.pos.x) / d, (pos.y - e.pos.y) / d, d) < d) continue
        luz = Math.max(luz, l.intensidad * (1 - d / l.radio))
      }
      return 1 - penumbra.peek() * (1 - Math.min(1, luz))
    }

    // Dibujo (solo en 2D con lienzo real): la oscuridad se pinta en una capa aparte, se le
    // «recortan» las luces y se pone encima del mundo, por debajo del HUD.
    if (lienzo?.ctx && typeof document !== 'undefined') {
      const capa = document.createElement('canvas')
      const cc = capa.getContext('2d')
      motor.dibujar(
        () => {
          const p = penumbra.peek()
          if (p < 0.01) return
          const { ctx, ancho, alto } = lienzo
          const k = ctx.getTransform().a // escala de la pantalla (retina)
          if (capa.width !== Math.round(ancho * k)) [capa.width, capa.height] = [Math.round(ancho * k), Math.round(alto * k)]
          const o = motor.aPantalla({ x: 0, y: 0 }) // la esquina de la vista, en negativo
          const vista = { x: -o.x, y: -o.y }

          cc.setTransform(k, 0, 0, k, 0, 0)
          cc.globalCompositeOperation = 'source-over'
          cc.clearRect(0, 0, ancho, alto)
          cc.globalAlpha = p
          cc.fillStyle = color
          cc.fillRect(0, 0, ancho, alto)
          cc.globalAlpha = 1
          cc.globalCompositeOperation = 'destination-out'
          const tenidas = []
          const mapa = mapaActual()
          for (const e of focos.peek()) {
            const l = { ...LUZ, ...e.luz }
            const r = l.radio * (1 + l.parpadeo * 0.08 * (Math.sin(t * 13 + e.pos.x) + Math.sin(t * 7.3)))
            const [x, y] = [e.pos.x - vista.x, e.pos.y - vista.y]
            if (x < -r || y < -r || x > ancho + r || y > alto + r) continue
            const i = Math.min(1, l.intensidad)
            const g = cc.createRadialGradient(x, y, 0, x, y, r)
            g.addColorStop(0, `rgba(0,0,0,${i})`)
            g.addColorStop(0.6, `rgba(0,0,0,${i * 0.6})`)
            g.addColorStop(1, 'rgba(0,0,0,0)')
            cc.fillStyle = g
            const zona = mapa && zonaIluminada(mapa, e.pos.x, e.pos.y, r)
            if (zona) cc.save(), trazar(cc, zona, vista.x, vista.y), cc.clip()
            cc.fillRect(x - r, y - r, r * 2, r * 2)
            if (zona) cc.restore()
            if (l.color) tenidas.push({ e, r, l, zona })
          }
          ctx.drawImage(capa, vista.x, vista.y, ancho, alto)

          // El tinte de color suma luz encima (modo 'lighter'), más visible cuanto más oscuro
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          for (const { e, r, l, zona } of tenidas) {
            if (zona) ctx.save(), trazar(ctx, zona), ctx.clip()
            const g = ctx.createRadialGradient(e.pos.x, e.pos.y, 0, e.pos.x, e.pos.y, r)
            g.addColorStop(0, l.color)
            g.addColorStop(1, 'transparent')
            ctx.globalAlpha = 0.22 * p * Math.min(1, l.intensidad)
            ctx.fillStyle = g
            ctx.fillRect(e.pos.x - r, e.pos.y - r, r * 2, r * 2)
            if (zona) ctx.restore()
          }
          ctx.restore()
        },
        { capa: 'mundo' },
      )
    }

    return { ambiente, oscuridad, hora, penumbra, esDeNoche, iluminacion, ...avisos.api }
  },
})
