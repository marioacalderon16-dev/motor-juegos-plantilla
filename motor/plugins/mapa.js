/**
 * motor/plugins/mapa.js  —  plugin «mapa»
 *
 * Mapa de casillas a partir de texto. Cada carácter es una casilla de `tam` píxeles:
 *   solidos ('#')      bloquean por todos los lados
 *   plataformas ('=')  solo se pisan desde arriba
 * Fuera del mapa, los lados izquierdo y derecho cuentan como pared; arriba y abajo, vacío.
 *
 * Además, entidades con `solido: true` y `caja` son plataformas que se pisan desde arriba
 * y llevan encima a quien esté sobre ellas (muévelas con `vel`, p. ej. con `ruta` de «patrones»).
 *
 *   bloquea: true      (con `caja`) no se puede atravesar por ningún lado: vasijas, cofres, personajes quietos
 *   empuje: { x, y }   impulso que se suma a `vel` y se frena solo (retroceso de un golpe); contra
 *                      una pared se para
 */

import { signal, onCleanup, atar } from '../senales.js'

export function crearMapa(filas, { tam = 40, solidos = '#', plataformas = '=' } = {}) {
  const celdas = filas.map((fila) => [...fila]) // modificable con cambiar()
  const columnas = Math.max(...filas.map((f) => f.length))
  const ancho = columnas * tam
  const alto = filas.length * tam

  const celda = (c, f) => celdas[f]?.[c] ?? ' '
  // Sube con cada cambio de casilla, por si alguien redibuja algo (p. ej. los muros en 3D)
  const cambios = signal(0)
  /** Cambia una casilla (p. ej. romper un bloque: cambiar(c, f, ' ')). */
  const cambiar = (c, f, ch) => {
    if (!celdas[f] || c < 0 || c >= columnas) return
    celdas[f][c] = ch
    cambios.update((n) => n + 1)
  }
  /** Centro en píxeles de una casilla. */
  const centro = (c, f) => ({ x: c * tam + tam / 2, y: f * tam + tam / 2 })
  const esSolida = (c, f) => {
    if (c < 0 || c >= columnas) return f >= 0 && f < filas.length
    return solidos.includes(celda(c, f))
  }
  const esPlataforma = (c, f) => plataformas.includes(celda(c, f))
  const casilla = (px) => Math.floor(px / tam)

  /** ¿Hay algo que pisar en este punto (en píxeles)? */
  const hayApoyo = (x, y) => esSolida(casilla(x), casilla(y)) || esPlataforma(casilla(x), casilla(y))

  /** Llama a fn(caracter, { x, y } centro, c, f) por cada casilla no vacía. */
  const recorrer = (fn) =>
    celdas.forEach((fila, f) =>
      fila.forEach((ch, c) => {
        if (ch !== ' ' && ch !== '.') fn(ch, centro(c, f), c, f)
      }),
    )

  return { filas, tam, columnas, ancho, alto, celda, cambiar, cambios, centro, esSolida, esPlataforma, casilla, hayApoyo, recorrer, solidos, plataformas }
}

/**
 * Mueve una entidad con `caja` y `vel` (más su `empuje`) contra el mapa, las plataformas `solidos`
 * y las entidades que `bloquean`, eje por eje.
 * Deja en `e.contacto` qué lados tocan algo, en `contacto.techoEn` la casilla golpeada con la
 * cabeza y en `e.sobre` la plataforma sólida que pisa.
 */
export function moverConMapa(e, dt, mapa, solidos = [], bloqueantes = []) {
  const { tam } = mapa
  const mw = e.caja.ancho / 2
  const mh = e.caja.alto / 2
  const contacto = { suelo: false, techo: false, izquierda: false, derecha: false }
  const rango = (desde, hasta) => [Math.floor(desde / tam), Math.floor((hasta - 0.001) / tam)]

  const vx = e.vel.x + (e.empuje?.x ?? 0)
  const vy = e.vel.y + (e.empuje?.y ?? 0)
  // ¿Se solapa con b? (solo cuenta si va hacia ella: así se puede salir si ya estaba dentro)
  const solapa = (b) => b !== e && !b.eliminada && Math.abs(e.pos.x - b.pos.x) < mw + b.caja.ancho / 2 && Math.abs(e.pos.y - b.pos.y) < mh + b.caja.alto / 2

  // Eje X
  e.pos.x += vx * dt
  const [f0, f1] = rango(e.pos.y - mh, e.pos.y + mh)
  const [c0, c1] = rango(e.pos.x - mw, e.pos.x + mw)
  for (let f = f0; f <= f1; f++) {
    if (vx > 0 && mapa.esSolida(c1, f)) {
      e.pos.x = c1 * tam - mw
      contacto.derecha = true
    } else if (vx < 0 && mapa.esSolida(c0, f)) {
      e.pos.x = (c0 + 1) * tam + mw
      contacto.izquierda = true
    }
  }
  for (const b of bloqueantes) {
    if (!solapa(b)) continue
    if (vx > 0 && b.pos.x > e.pos.x) {
      e.pos.x = b.pos.x - b.caja.ancho / 2 - mw
      contacto.derecha = true
    } else if (vx < 0 && b.pos.x < e.pos.x) {
      e.pos.x = b.pos.x + b.caja.ancho / 2 + mw
      contacto.izquierda = true
    }
  }
  if (contacto.derecha || contacto.izquierda) {
    e.vel.x = 0
    if (e.empuje) e.empuje.x = 0
  }

  // Eje Y
  const pieAntes = e.pos.y + mh
  e.pos.y += vy * dt
  const [d0, d1] = rango(e.pos.x - mw, e.pos.x + mw)
  const [g0, g1] = rango(e.pos.y - mh, e.pos.y + mh)
  for (let c = d0; c <= d1; c++) {
    const pisaPlataforma = mapa.esPlataforma(c, g1) && pieAntes <= g1 * tam + 0.001
    if (vy > 0 && (mapa.esSolida(c, g1) || pisaPlataforma)) {
      e.pos.y = g1 * tam - mh
      contacto.suelo = true
    } else if (vy < 0 && mapa.esSolida(c, g0)) {
      e.pos.y = (g0 + 1) * tam + mh
      contacto.techo = true
      // La casilla golpeada es la más centrada sobre la cabeza
      const distancia = Math.abs((c + 0.5) * tam - e.pos.x)
      if (!contacto.techoEn || distancia < contacto.techoEn.distancia) contacto.techoEn = { c, f: g0, distancia }
    }
  }

  for (const b of bloqueantes) {
    if (!solapa(b)) continue
    if (vy > 0 && b.pos.y > e.pos.y) {
      e.pos.y = b.pos.y - b.caja.alto / 2 - mh
      contacto.suelo = true
    } else if (vy < 0 && b.pos.y < e.pos.y) {
      e.pos.y = b.pos.y + b.caja.alto / 2 + mh
      contacto.techo = true
    }
  }

  // Plataformas sólidas (entidades): solo se pisan desde arriba
  e.sobre = null
  if (vy >= 0 && !contacto.suelo) {
    for (const p of solidos) {
      if (p === e || p.eliminada) continue
      const arriba = p.pos.y - p.caja.alto / 2
      const solapa = e.pos.x + mw > p.pos.x - p.caja.ancho / 2 && e.pos.x - mw < p.pos.x + p.caja.ancho / 2
      if (solapa && pieAntes <= arriba + 0.5 && e.pos.y + mh >= arriba) {
        e.pos.y = arriba - mh
        contacto.suelo = true
        e.sobre = p
        break
      }
    }
  }
  if (contacto.suelo || contacto.techo) {
    e.vel.y = 0
    if (e.empuje) e.empuje.y = 0
  }

  e.contacto = contacto
}

/**
 * Plugin: m.cargarMapa(filas, { tam, solidos, plataformas, colores, leyenda, relieve }) y m.mapa (señal).
 * Las entidades con `caja` y `vel` chocan con el mapa (salvo `fantasma`) y reciben `contacto`.
 * El mapa define el tamaño del mundo y se dibuja solo (únicamente las casillas visibles).
 */
export const mapa = () => ({
  nombre: 'mapa',
  instalar({ motor, sistema, movedor, dibujarMundo, tamMundo, contexto }) {
    const { lienzo, mundo } = motor
    const actual = signal(null)
    const solidos = mundo.consulta('solido', 'caja', 'pos')
    const bloqueantes = mundo.consulta('bloquea', 'caja', 'pos')
    const golpes = []
    let colores = {}
    let tiles = null
    let relieve = null

    // Plataformas sólidas: se mueven antes que nadie y arrastran a quien llevan encima
    sistema('fisica', (dt) => {
      const pasajeros = mundo.consulta('caja', 'vel').peek()
      for (const p of solidos.peek()) {
        if (!p.vel) continue
        const dx = p.vel.x * dt
        const dy = p.vel.y * dt
        p.pos.x += dx
        p.pos.y += dy
        for (const e of pasajeros) {
          if (e.sobre === p) {
            e.pos.x += dx
            e.pos.y += dy
          }
        }
      }
    })

    const registrarGolpe = (caracteres, fn, siActiva = (f) => f) => {
      const item = [caracteres, siActiva(atar(fn))]
      golpes.push(item)
      onCleanup(() => {
        const i = golpes.indexOf(item)
        if (i >= 0) golpes.splice(i, 1)
      })
    }
    contexto((_, siActiva) => ({ alGolpearCasilla: (caracteres, fn) => registrarGolpe(caracteres, fn, siActiva) }))

    tamMundo(() => actual.peek() ?? lienzo)

    movedor((e, dt) => {
      if (e.solido) return true // ya se movió en la fase de física
      const m = actual.peek()
      if (!m || !e.caja || e.fantasma) return false
      moverConMapa(e, dt, m, solidos.peek(), bloqueantes.peek())
      // El empuje se frena solo
      if (e.empuje) {
        const freno = Math.max(0, 1 - 9 * dt)
        e.empuje.x = Math.abs(e.empuje.x) < 5 ? 0 : e.empuje.x * freno
        e.empuje.y = Math.abs(e.empuje.y) < 5 ? 0 : e.empuje.y * freno
      }
      // Golpe con la cabeza: avisar a quien escuche ese carácter
      const golpe = e.contacto.techoEn
      if (golpe) {
        const ch = m.celda(golpe.c, golpe.f)
        for (const [caracteres, fn] of [...golpes]) {
          if (caracteres.includes(ch)) fn({ c: golpe.c, f: golpe.f, caracter: ch, pos: m.centro(golpe.c, golpe.f) }, e)
        }
      }
      return true
    })

    dibujarMundo((vista) => {
      const m = actual.peek()
      if (!m) return
      for (let f = m.casilla(vista.y); f <= m.casilla(vista.y + lienzo.alto); f++) {
        for (let c = m.casilla(vista.x); c <= m.casilla(vista.x + lienzo.ancho); c++) {
          const ch = m.celda(c, f)
          // Con tileset (y la imagen cargada por «sprites»), la casilla se dibuja con su imagen
          const img = tiles && tiles.casillas[ch] !== undefined && motor.imagen?.(tiles.imagen)
          if (img) {
            const t = tiles.tam
            const i = tiles.casillas[ch]
            const columnas = Math.max(1, Math.floor(img.naturalWidth / t))
            lienzo.imagen(img, [(i % columnas) * t, Math.floor(i / columnas) * t, t, t], c * m.tam, f * m.tam, m.tam, m.tam)
            continue
          }
          const color = colores[ch]
          if (color) lienzo.rect(c * m.tam, f * m.tam, m.tam, m.esPlataforma(c, f) ? m.tam * 0.3 : m.tam, color)
          // Vista desde arriba: borde claro en las paredes y cara oscura en las que dan a un hueco
          if (relieve && m.esSolida(c, f)) {
            lienzo.rect(c * m.tam, f * m.tam, m.tam, 2, relieve.borde)
            if (!m.esSolida(c, f + 1) && f + 1 < m.filas.length) lienzo.rect(c * m.tam, (f + 1) * m.tam - m.tam / 4, m.tam, m.tam / 4, relieve.cara)
          }
        }
      }
    })

    /**
     * Carga un mapa de texto y crea entidades con `leyenda`: { 'C': (pos) => mundo.crear({ pos, … }) }.
     * `tiles: { imagen, tam, casillas: { '#': 0, '=': 1 } }` dibuja las casillas con un tileset
     * (imagen cargada con el plugin «sprites»; índice de izquierda a derecha y de arriba abajo).
     * Lo que no esté en el tileset se dibuja con `colores`.
     * `relieve: { borde, cara }` (vista desde arriba) da a las paredes un borde claro arriba y una
     * cara oscura donde dan a un hueco.
     * Dentro de una escena, se descarga al salir.
     */
    const cargarMapa = (filas, { tam, solidos, plataformas, colores: c = {}, tiles: t = null, relieve: rel = null, leyenda = {} } = {}) => {
      const nuevo = crearMapa(filas, { tam, solidos, plataformas })
      actual.set(nuevo)
      colores = c
      tiles = t
      relieve = rel
      nuevo.colores = c
      nuevo.recorrer((ch, pos) => leyenda[ch]?.(pos))
      onCleanup(() => actual.peek() === nuevo && actual.set(null))
      return nuevo
    }

    return {
      mapa: actual,
      cargarMapa,
      /** m.alGolpearCasilla('?B', (casilla, entidad) => …) al golpear esas casillas desde abajo */
      alGolpearCasilla: (caracteres, fn) => registrarGolpe(caracteres, fn),
    }
  },
})
