/**
 * motor/escenas.js
 *
 * Director de escenas con pila. Cada escena (capa) se monta en su propia raíz:
 * lo que crea (sistemas, effects, capas de dibujo, onCleanup) se destruye al desmontarla.
 *
 *   ir(nombre, datos)                 desmonta todas y monta esa
 *   abrir(nombre, datos, { congelar }) monta encima sin desmontar la de abajo
 *   cerrar(capa?)                     desmonta esa capa (por defecto, la de arriba)
 *
 * Una capa está `activa` si ninguna de las de encima la congela (congelar: true por defecto).
 * Las órdenes se aplican al terminar el effect o paso en curso, nunca a mitad.
 */

import { signal, computed, effect, untrack, raiz, onCleanup } from './senales.js'

/**
 * escenas: { nombre: (contexto, datos) => void }
 * contexto(capa): lo que recibe cada escena (el motor); se pide al montar.
 */
export function crearDirector(escenas, contexto = () => ({})) {
  const pila = signal([])
  const ordenes = []
  const hayOrdenes = signal(0)

  const actual = computed(() => {
    const arriba = pila().at(-1)
    return arriba ? { nombre: arriba.nombre, datos: arriba.datos } : null
  })

  const validar = (nombre) => {
    if (!escenas[nombre]) throw new Error(`Escena desconocida: «${nombre}» (hay: ${Object.keys(escenas).join(', ')})`)
  }

  const pedir = (orden) => {
    ordenes.push(orden)
    hayOrdenes.update((n) => n + 1)
  }

  const montar = ({ nombre, datos, congelar }) => {
    const capa = { nombre, datos, congela: congelar }
    capa.activa = computed(() => {
      const capas = pila()
      const i = capas.indexOf(capa)
      return i >= 0 && capas.slice(i + 1).every((c) => !c.congela)
    })
    pila.update((capas) => [...capas, capa])
    // liberar se guarda antes de montar: si la escena falla a medias, también se desmonta
    raiz((liberar) => {
      capa.liberar = liberar
      escenas[nombre](contexto(capa), datos)
    })
  }

  const desmontar = (capa) => {
    if (!pila.peek().includes(capa)) return
    pila.update((capas) => capas.filter((c) => c !== capa))
    capa.liberar()
  }

  const desmontarTodas = () => pila.peek().toReversed().forEach(desmontar)

  effect(() => {
    hayOrdenes()
    untrack(() => {
      while (ordenes.length) {
        const orden = ordenes.shift()
        if (orden.tipo === 'ir') {
          desmontarTodas()
          montar(orden)
        } else if (orden.tipo === 'abrir') {
          montar(orden)
        } else {
          desmontar(orden.capa ?? pila.peek().at(-1))
        }
      }
    })
  })
  onCleanup(desmontarTodas)

  return {
    pila,
    actual,
    validar,
    ir: (nombre, datos = {}) => {
      validar(nombre)
      pedir({ tipo: 'ir', nombre, datos, congelar: true })
    },
    abrir: (nombre, datos = {}, { congelar = true } = {}) => {
      validar(nombre)
      pedir({ tipo: 'abrir', nombre, datos, congelar })
    },
    cerrar: (capa) => pedir({ tipo: 'cerrar', capa }),
  }
}
