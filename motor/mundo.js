/**
 * motor/mundo.js
 *
 * Entidades y consultas. Los componentes son objetos planos que los sistemas mutan
 * en cada paso, sin coste reactivo; lo reactivo es qué entidades hay.
 *
 * Cada consulta mantiene su propia lista y solo añade o quita lo que encaja, así crear
 * o eliminar cuesta lo mismo con 10 entidades que con 3.000. Las listas se copian solo
 * si alguien las está recorriendo («copia al escribir»): recorrer una consulta mientras
 * se crea o elimina sigue siendo seguro.
 *
 * Qué consultas incluyen a una entidad se decide al crearla (o con mundo.revisar(e)
 * si le añades o quitas componentes después).
 */

import { signal, lote } from './senales.js'

export function crearMundo() {
  const consultas = new Map() // clave ('pos,vel') → consulta
  let siguienteId = 1

  const crearConsulta = (componentes) => {
    const cambios = signal(0)
    let miembros = []
    let prestada = false // alguien tiene la lista actual: copiarla antes de modificarla

    const leer = () => {
      cambios()
      prestada = true
      return miembros
    }
    leer.peek = () => {
      prestada = true
      return miembros
    }
    leer.encaja = (e) => componentes.every((c) => c in e)
    leer.modificar = (fn) => {
      if (prestada) {
        miembros = miembros.slice()
        prestada = false
      }
      fn(miembros)
      cambios.update((n) => n + 1)
    }
    return leer
  }

  /** Todas las entidades, en orden de creación (también es una consulta). */
  const entidades = crearConsulta([])
  consultas.set('', entidades)

  const quitarDe = (q, entidad) =>
    q.modificar((lista) => {
      const i = lista.indexOf(entidad)
      if (i >= 0) lista.splice(i, 1)
    })

  /** crear({ pos: {x, y}, vel: {x, y}, radio: 10, ... }) */
  const crear = (componentes) => {
    const entidad = { id: siguienteId++, ...componentes }
    lote(() => {
      for (const q of consultas.values()) if (q.encaja(entidad)) q.modificar((lista) => lista.push(entidad))
    })
    return entidad
  }

  // `eliminada` permite saltarse en el mismo recorrido una entidad ya retirada
  const eliminar = (entidad) => {
    if (entidad.eliminada) return
    entidad.eliminada = true
    lote(() => {
      for (const q of consultas.values()) if (q.encaja(entidad)) quitarDe(q, entidad)
    })
  }

  /** Vuelve a decidir en qué consultas está la entidad (tras añadirle o quitarle componentes). */
  const revisar = (entidad) => {
    if (entidad.eliminada) return
    lote(() => {
      for (const q of consultas.values()) {
        const esta = q.peek().includes(entidad)
        if (q.encaja(entidad) && !esta) q.modificar((lista) => lista.push(entidad))
        else if (!q.encaja(entidad) && esta) quitarDe(q, entidad)
      }
    })
  }

  /**
   * consulta('pos', 'vel') → lista reactiva de las entidades que tienen esos componentes.
   * Se lee como un computed (`q()` suscribe, `q.peek()` no) y solo cambia si cambia quién encaja.
   * Las consultas con los mismos componentes se comparten.
   */
  const consulta = (...componentes) => {
    const clave = [...componentes].sort().join(',')
    if (!consultas.has(clave)) {
      const q = crearConsulta(componentes)
      q.modificar((lista) => lista.push(...entidades.peek().filter(q.encaja)))
      consultas.set(clave, q)
    }
    return consultas.get(clave)
  }

  /** Las entidades con ese `tipo` ahora mismo (sin suscribirse): mundo.todas('slime'). */
  const todas = (tipo) => entidades.peek().filter((e) => e.tipo === tipo)

  const vaciar = () =>
    lote(() => {
      for (const e of entidades.peek()) e.eliminada = true
      for (const q of consultas.values()) q.modificar((lista) => lista.splice(0))
    })

  return { entidades, crear, eliminar, revisar, consulta, todas, vaciar }
}

/** Rectángulo de una entidad con `caja: { ancho, alto }` (centrada en `pos`). */
export const bordes = ({ pos, caja }) => ({
  izq: pos.x - caja.ancho / 2,
  der: pos.x + caja.ancho / 2,
  arr: pos.y - caja.alto / 2,
  aba: pos.y + caja.alto / 2,
})

const mitades = (e) => (e.caja ? [e.caja.ancho / 2, e.caja.alto / 2] : [e.radio ?? 0, e.radio ?? 0])

/**
 * Dónde está b respecto a a: 'arriba' | 'abajo' | 'izquierda' | 'derecha'.
 * Es el eje en el que menos se solapan (por donde «entró» b).
 */
export const ladoDeChoque = (a, b) => {
  const [aw, ah] = mitades(a)
  const [bw, bh] = mitades(b)
  const dx = b.pos.x - a.pos.x
  const dy = b.pos.y - a.pos.y
  const solapeX = aw + bw - Math.abs(dx)
  const solapeY = ah + bh - Math.abs(dy)
  if (solapeY < solapeX) return dy > 0 ? 'abajo' : 'arriba'
  return dx > 0 ? 'derecha' : 'izquierda'
}

/** ¿Está el punto { x, y } dentro de la entidad (círculo o caja)? */
export const contiene = (e, { x, y }) => {
  if (e.caja) {
    const r = bordes(e)
    return x >= r.izq && x <= r.der && y >= r.arr && y <= r.aba
  }
  const dx = x - e.pos.x
  const dy = y - e.pos.y
  return dx * dx + dy * dy <= (e.radio ?? 0) ** 2
}

/** Colisión entre entidades con `pos` y `radio` (círculo) o `caja` (rectángulo). */
export const chocan = (a, b) => {
  if (a.caja && b.caja) {
    const ra = bordes(a)
    const rb = bordes(b)
    return ra.izq < rb.der && ra.der > rb.izq && ra.arr < rb.aba && ra.aba > rb.arr
  }
  if (a.caja || b.caja) {
    const [caja, circulo] = a.caja ? [a, b] : [b, a]
    const r = bordes(caja)
    const dx = circulo.pos.x - Math.max(r.izq, Math.min(circulo.pos.x, r.der))
    const dy = circulo.pos.y - Math.max(r.arr, Math.min(circulo.pos.y, r.aba))
    return dx * dx + dy * dy < (circulo.radio ?? 0) ** 2
  }
  const dx = a.pos.x - b.pos.x
  const dy = a.pos.y - b.pos.y
  const r = (a.radio ?? 0) + (b.radio ?? 0)
  return dx * dx + dy * dy < r * r
}
