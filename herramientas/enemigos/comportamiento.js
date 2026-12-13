/**
 * Comportamiento de enemigos para un mapa de casillas (vista desde arriba).
 *   m.cadaPaso((dt) => {
 *     for (const e of m.mundo.todas('enemigo')) {
 *       const bala = moverEnemigo(e, TIPOS[e.clase], { objetivo: heroe.pos, mapa: m.mapa.peek(), dt })
 *       if (bala) m.mundo.crear({ tipo: 'bala', ...bala })
 *     }
 *   })
 * La entidad necesita pos y vel (con caja, el plugin «mapa» la hace chocar con los muros).
 * Deja en ella `estado` (patrulla | alerta | caza | busca), `rumbo` (rad) y `ruta` (casillas).
 *
 * Tipo:
 *   patrulla      quieto (vigila girando) | ronda (va y vuelve) | deambular
 *   velocidad     al patrullar; velocidadCaza al cazar
 *   vision        alcance en px; angulo del cono en grados; oido: radio en el que nota al héroe sin verlo
 *   reaccion      segundos parado con «!» antes de reaccionar
 *   memoria       segundos que sigue buscando donde lo vio por última vez
 *   caza          perseguir | mantener (a `distancia`, rodeándolo) | huir | ninguna
 *   disparo       { cadencia (disparos por segundo, 0 = no dispara), velocidad, alcance }
 */
export const TIPO = {
  color: '#dc2626',
  tam: 24,
  patrulla: 'ronda',
  velocidad: 60,
  velocidadCaza: 120,
  vision: 220,
  angulo: 100,
  oido: 50,
  reaccion: 0.4,
  memoria: 2.5,
  caza: 'perseguir',
  distancia: 160,
  disparo: { cadencia: 0, velocidad: 260, alcance: 260 },
}

const DIRECCIONES = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const diferencia = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** ¿Hay línea de vista entre dos puntos? (sin muros entre medias) */
export function seVe(mapa, a, b) {
  const pasos = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (mapa.tam / 4))
  for (let i = 1; i < pasos; i++) {
    const [x, y] = [a.x + ((b.x - a.x) * i) / pasos, a.y + ((b.y - a.y) * i) / pasos]
    if (mapa.esSolida(Math.floor(x / mapa.tam), Math.floor(y / mapa.tam))) return false
  }
  return true
}

/** Camino más corto por casillas libres (búsqueda en anchura), sin la casilla de salida. */
export function camino(mapa, desde, hasta, max = 2000) {
  const t = mapa.tam
  const [c0, f0, c1, f1] = [Math.floor(desde.x / t), Math.floor(desde.y / t), Math.floor(hasta.x / t), Math.floor(hasta.y / t)]
  const clave = (c, f) => f * 10000 + c
  const previo = new Map([[clave(c0, f0), null]])
  const cola = [[c0, f0]]
  for (let i = 0; i < cola.length && i < max; i++) {
    const [c, f] = cola[i]
    if (c === c1 && f === f1) {
      const ruta = []
      for (let k = clave(c, f); previo.get(k) !== null; k = previo.get(k)) ruta.unshift([k % 10000, Math.floor(k / 10000)])
      return ruta
    }
    for (const [dc, df] of DIRECCIONES) {
      const [nc, nf] = [c + dc, f + df]
      if (mapa.esSolida(nc, nf) || previo.has(clave(nc, nf))) continue
      previo.set(clave(nc, nf), clave(c, f))
      cola.push([nc, nf])
    }
  }
  return []
}

export function moverEnemigo(e, tipo, { objetivo, mapa, dt }) {
  const s = (e.ia ??= { espera: 0, recuerdo: 0, ultimo: null, cambio: 0, recalcular: 0, enfriar: 0, inicio: { ...e.pos } })
  e.rumbo ??= 0
  e.estado ??= 'patrulla'
  const t = mapa.tam
  const dx = objetivo.x - e.pos.x
  const dy = objetivo.y - e.pos.y
  const dist = Math.hypot(dx, dy)
  const haciaEl = Math.atan2(dy, dx)

  // ¿Lo nota? Por oído, o dentro del cono de visión y sin muros entre medias
  const enCono = dist < tipo.vision && Math.abs(diferencia(haciaEl, e.rumbo)) < ((tipo.angulo / 2) * Math.PI) / 180
  const lo = dist < tipo.oido || (enCono && seVe(mapa, e.pos, objetivo))
  e.viendo = lo

  if (lo && tipo.caza !== 'ninguna') {
    if (e.estado === 'patrulla' || e.estado === 'busca') {
      if (e.estado === 'patrulla') s.espera = tipo.reaccion
      e.estado = s.espera > 0 ? 'alerta' : 'caza'
    }
    s.ultimo = { ...objetivo }
    s.recuerdo = tipo.memoria
  } else if (e.estado === 'caza' || e.estado === 'alerta') e.estado = 'busca'

  const ir = (destino, v) => {
    // Directo si se ve el destino; si no, por el camino de casillas
    let punto = destino
    if (!seVe(mapa, e.pos, destino)) {
      s.recalcular -= dt
      if (s.recalcular <= 0 || !e.ruta?.length) ((e.ruta = camino(mapa, e.pos, destino)), (s.recalcular = 0.3))
      while (e.ruta.length && Math.floor(e.pos.x / t) === e.ruta[0][0] && Math.floor(e.pos.y / t) === e.ruta[0][1]) e.ruta.shift()
      if (e.ruta.length) punto = mapa.centro(...e.ruta[0])
    } else e.ruta = []
    const [ax, ay] = [punto.x - e.pos.x, punto.y - e.pos.y]
    const d = Math.hypot(ax, ay) || 1
    e.vel.x = (ax / d) * v
    e.vel.y = (ay / d) * v
    return d
  }
  const libreDelante = (angulo) => !mapa.esSolida(Math.floor((e.pos.x + Math.cos(angulo) * t * 0.7) / t), Math.floor((e.pos.y + Math.sin(angulo) * t * 0.7) / t))

  let disparo = null
  if (e.estado === 'alerta') {
    e.vel.x = e.vel.y = 0
    e.rumbo = haciaEl
    s.espera -= dt
    if (s.espera <= 0) e.estado = 'caza'
  } else if (e.estado === 'caza') {
    const v = tipo.velocidadCaza
    if (tipo.caza === 'perseguir') ir(objetivo, v)
    else if (tipo.caza === 'huir') {
      const huida = { x: e.pos.x - dx, y: e.pos.y - dy }
      e.vel.x = (-dx / (dist || 1)) * v
      e.vel.y = (-dy / (dist || 1)) * v
      if (!libreDelante(Math.atan2(huida.y - e.pos.y, huida.x - e.pos.x))) (e.vel.x = (-dy / (dist || 1)) * v), (e.vel.y = (dx / (dist || 1)) * v)
    } else if (tipo.caza === 'mantener') {
      if (dist > tipo.distancia * 1.15) ir(objetivo, v)
      else {
        const alejar = dist < tipo.distancia * 0.85 ? -1 : 0
        e.vel.x = ((dx * alejar - dy * 0.8) / (dist || 1)) * v * 0.7
        e.vel.y = ((dy * alejar + dx * 0.8) / (dist || 1)) * v * 0.7
      }
    }
    e.rumbo = haciaEl
    const d = tipo.disparo
    s.enfriar -= dt
    if (d?.cadencia > 0 && dist < d.alcance && e.viendo && s.enfriar <= 0) {
      s.enfriar = 1 / d.cadencia
      disparo = { pos: { ...e.pos }, vel: { x: Math.cos(haciaEl) * d.velocidad, y: Math.sin(haciaEl) * d.velocidad }, vida: d.alcance / d.velocidad }
    }
  } else if (e.estado === 'busca') {
    s.recuerdo -= dt
    const d = ir(s.ultimo, tipo.velocidad * 1.2)
    if (e.vel.x || e.vel.y) e.rumbo = Math.atan2(e.vel.y, e.vel.x)
    if (s.recuerdo <= 0 || d < 6) (e.estado = 'patrulla'), (e.ruta = []), (e.rumbo = Math.round(e.rumbo / (Math.PI / 2)) * (Math.PI / 2))
  } else {
    // Patrulla
    const v = tipo.velocidad
    if (tipo.patrulla === 'quieto') {
      const d = ir(s.inicio, v)
      if (d < 4) {
        e.vel.x = e.vel.y = 0
        s.cambio += dt
        e.rumbo += Math.sin(s.cambio * 0.8) * dt * 1.2
      }
    } else {
      s.cambio -= dt
      if (tipo.patrulla === 'ronda' && !libreDelante(e.rumbo)) e.rumbo += Math.PI
      if (tipo.patrulla === 'deambular' && (s.cambio <= 0 || !libreDelante(e.rumbo))) {
        const libres = DIRECCIONES.map(([x, y]) => Math.atan2(y, x)).filter(libreDelante)
        if (libres.length) e.rumbo = libres[Math.floor(Math.random() * libres.length)]
        s.cambio = 1 + Math.random() * 2
      }
      e.vel.x = Math.cos(e.rumbo) * v
      e.vel.y = Math.sin(e.rumbo) * v
    }
  }
  return disparo
}
