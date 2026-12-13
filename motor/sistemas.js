/**
 * motor/sistemas.js
 *
 * Reglas para las escenas: choques y temporizadores. Se construyen sobre cadaPaso,
 * así que en una escena solo actúan mientras está activa.
 */

import { chocan, ladoDeChoque } from './mundo.js'
import { crearRejilla, recorrerParejas } from './rejilla.js'

/**
 * Llama a fn(a, b, lado) cuando una entidad con el componente `a` toca otra con `b`.
 * `lado` es dónde está b respecto a a: 'arriba' | 'abajo' | 'izquierda' | 'derecha'.
 * alChocar('jugador', 'enemigo', (jugador, enemigo, lado) => lado === 'abajo' && …)
 */
export const crearAlChocar = ({ cadaPaso, mundo }) => (a, b, fn) => {
  const grupoA = mundo.consulta(a, 'pos')
  const grupoB = mundo.consulta(b, 'pos')
  const rejilla = crearRejilla()
  return cadaPaso(() => {
    recorrerParejas(grupoA.peek(), grupoB.peek(), rejilla, (ea, eb) => {
      if (ea.eliminada) return false
      if (ea !== eb && !eb.eliminada && chocan(ea, eb)) fn(ea, eb, ladoDeChoque(ea, eb))
    })
  })
}

/**
 * Temporizadores en tiempo simulado (se detienen en pausa).
 * cada(segundos | () => segundos, fn) repite; despues(segundos, fn) una vez.
 */
export const crearTemporizadores = ({ cadaPaso }) => {
  const cada = (intervalo, fn) => {
    const valor = () => (typeof intervalo === 'function' ? intervalo() : intervalo)
    let restante = valor()
    return cadaPaso((dt) => {
      restante -= dt
      if (restante > 0) return
      restante += valor()
      fn()
    })
  }

  const despues = (segundos, fn) => {
    let restante = segundos
    const parar = cadaPaso((dt) => {
      restante -= dt
      if (restante > 0) return
      parar()
      fn()
    })
    return parar
  }

  return { cada, despues }
}
