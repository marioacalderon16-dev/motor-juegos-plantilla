/**
 * motor/senales.js
 *
 * Núcleo reactivo: signal, computed, effect, lote, untrack, raiz y onCleanup.
 * Es lo único que usa el motor: todo el estado del juego vive en señales.
 */

// Nodo (computed o effect) que está leyendo ahora: se suscribe a lo que lea
let observador = null
// Dueño actual (effect o raíz): adopta los effects y onCleanup creados mientras está activo
let propietario = null
let profundidadLote = 0
const pendientes = new Set()

const rastrear = (fuente) => {
  if (!observador) return
  fuente.subs.add(observador)
  observador.deps.add(fuente)
  // Un effect recuerda la versión que leyó (si luego la escribe él mismo, debe volver a correr)
  if (observador.versiones && !observador.versiones.has(fuente)) observador.versiones.set(fuente, fuente.version)
}

const notificar = (subs) => {
  for (const sub of [...subs]) sub.marcar()
}

const soltarDeps = (nodo) => {
  for (const dep of nodo.deps) dep.subs.delete(nodo)
  nodo.deps.clear()
}

// Libera primero los hijos (en orden inverso) y luego los onCleanup
const liberarPropios = (nodo) => {
  const hijos = nodo.hijos.splice(0)
  for (let i = hijos.length - 1; i >= 0; i--) hijos[i].liberar()
  const limpiezas = nodo.limpiezas.splice(0)
  for (let i = limpiezas.length - 1; i >= 0; i--) {
    try {
      untrack(limpiezas[i])
    } catch (error) {
      console.error('[onCleanup]', error)
    }
  }
}

const vaciar = () => {
  profundidadLote++
  try {
    let vueltas = 0
    while (pendientes.size) {
      if (++vueltas > 1000) {
        pendientes.clear()
        throw new Error('Bucle infinito: un effect escribe una señal que él mismo lee')
      }
      const lista = [...pendientes]
      pendientes.clear()
      for (const efecto of lista) {
        if (!efecto.vivo) continue
        try {
          if (!efecto.cambio()) continue
        } catch (error) {
          alFallarEffect(error)
          continue
        }
        efecto.ejecutar()
      }
    }
  } finally {
    profundidadLote--
  }
}

/**
 * Agrupa escrituras: los effects corren una sola vez al terminar el lote.
 */
export function lote(fn) {
  profundidadLote++
  try {
    return fn()
  } finally {
    if (--profundidadLote === 0) vaciar()
  }
}

/**
 * Valor reactivo. `s()` lee (y suscribe), `s.set(v)`, `s.update(fn)`, `s.peek()` lee sin suscribir.
 * `igual` decide si un valor nuevo cuenta como cambio (por defecto Object.is).
 */
export function signal(inicial, { igual = Object.is } = {}) {
  // `version` sube con cada cambio: los effects la usan para saber si deben volver a correr
  const nodo = { valor: inicial, version: 0, subs: new Set() }
  const leer = () => {
    rastrear(nodo)
    return nodo.valor
  }
  leer.peek = () => nodo.valor
  leer.set = (valor) => {
    if (igual(nodo.valor, valor)) return
    nodo.valor = valor
    nodo.version++
    lote(() => notificar(nodo.subs))
  }
  leer.update = (fn) => leer.set(fn(nodo.valor))
  return leer
}

/**
 * Valor derivado, perezoso y cacheado: se recalcula solo al leerse tras cambiar sus fuentes.
 * Si el resultado es `igual` al anterior, los effects que dependen de él no vuelven a correr.
 */
export function computed(fn, { igual = Object.is } = {}) {
  const nodo = {
    valor: undefined,
    version: 0,
    sucio: true,
    fallo: false,
    subs: new Set(),
    deps: new Set(),
    marcar() {
      if (this.sucio && !this.fallo) return
      this.sucio = true
      notificar(this.subs)
    },
  }
  const actualizar = () => {
    if (!nodo.sucio) return
    soltarDeps(nodo)
    const previo = observador
    observador = nodo
    try {
      const valor = fn()
      if (nodo.version === 0 || !igual(nodo.valor, valor)) {
        nodo.valor = valor
        nodo.version++
      }
      nodo.sucio = false
      nodo.fallo = false
    } catch (error) {
      // Sigue pendiente, pero el próximo cambio debe avisar a los suscriptores.
      nodo.fallo = true
      throw error
    } finally {
      observador = previo
    }
  }
  nodo.actualizar = actualizar
  const leer = () => {
    try {
      actualizar()
    } finally {
      rastrear(nodo)
    }
    return nodo.valor
  }
  leer.peek = () => {
    actualizar()
    return nodo.valor
  }
  return leer
}

/**
 * Reacción: corre ya y vuelve a correr cuando cambia algo de lo que leyó.
 * Puede devolver una función de limpieza. Devuelve la función que lo destruye.
 */
// Quién recibe los errores de los effects (el motor los muestra en pantalla)
let alFallarEffect = (error) => console.error('[effect]', error)

/** Cambia quién recibe los errores de los effects; devuelve cómo restaurar el anterior. */
export function alFallar(fn) {
  const previo = alFallarEffect
  alFallarEffect = fn
  return () => (alFallarEffect = previo)
}

export function effect(fn) {
  const nodo = {
    deps: new Set(),
    hijos: [],
    limpiezas: [],
    vivo: true,
    versiones: null, // versión de cada dependencia en la última ejecución
    marcar() {
      if (this.vivo) pendientes.add(this)
    },
    // ¿Cambió de verdad alguna dependencia? (un computed puede recalcularse y dar lo mismo)
    cambio() {
      if (!this.versiones) return true
      for (const [dep, version] of this.versiones) {
        dep.actualizar?.()
        if (dep.version !== version) return true
      }
      return false
    },
    ejecutar() {
      if (!this.vivo) return
      pendientes.delete(this)
      soltarDeps(this)
      liberarPropios(this)
      const [obs, prop] = [observador, propietario]
      observador = propietario = this
      this.versiones = new Map()
      try {
        const limpieza = fn()
        if (typeof limpieza === 'function') this.limpiezas.push(limpieza)
      } catch (error) {
        alFallarEffect(error)
      } finally {
        observador = obs
        propietario = prop
      }
    },
    liberar() {
      if (!this.vivo) return
      this.vivo = false
      pendientes.delete(this)
      soltarDeps(this)
      liberarPropios(this)
    },
  }
  if (propietario) propietario.hijos.push(nodo)
  lote(() => nodo.ejecutar())
  return () => nodo.liberar()
}

/**
 * Lee señales sin suscribirse.
 */
export function untrack(fn) {
  const previo = observador
  observador = null
  try {
    return fn()
  } finally {
    observador = previo
  }
}

/**
 * Registra una limpieza en el dueño actual (effect o raíz).
 */
export function onCleanup(fn) {
  if (propietario) propietario.limpiezas.push(fn)
}

/**
 * Devuelve fn atada al dueño actual: lo que cree al llamarla (effects, temporizadores,
 * onCleanup) pertenecerá a ese dueño, no a quien la llame. Así un temporizador creado
 * dentro de un sistema vive con la escena que registró el sistema, no con su effect.
 */
export function atar(fn) {
  const dueno = propietario
  return (...args) => {
    const previo = propietario
    propietario = dueno
    try {
      return fn(...args)
    } finally {
      propietario = previo
    }
  }
}

/**
 * Ámbito independiente: todo lo creado dentro se destruye con `liberar()`.
 */
export function raiz(fn) {
  const nodo = {
    hijos: [],
    limpiezas: [],
    liberar() {
      liberarPropios(this)
    },
  }
  const [obs, prop] = [observador, propietario]
  observador = null
  propietario = nodo
  try {
    return fn(() => nodo.liberar())
  } finally {
    observador = obs
    propietario = prop
  }
}
