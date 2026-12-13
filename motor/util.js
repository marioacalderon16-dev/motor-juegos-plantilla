/**
 * motor/util.js
 *
 * Utilidades numéricas para que los juegos no toquen Math directamente.
 */

export const azar = (min, max) => min + Math.random() * (max - min)
export const probabilidad = (p) => Math.random() < p
export const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)]
export const entero = Math.floor
export const limitar = (valor, min, max) => Math.max(min, Math.min(max, valor))

/** Llama a fn(i) n veces. */
export const repetir = (n, fn) => {
  for (let i = 0; i < n; i++) fn(i)
}

/** Vector de longitud `magnitud` en una dirección al azar. */
export const direccionAlAzar = (magnitud = 1) => {
  const angulo = azar(0, Math.PI * 2)
  return { x: Math.cos(angulo) * magnitud, y: Math.sin(angulo) * magnitud }
}

/** Acerca `valor` a `objetivo` como mucho `paso` unidades. */
export const acercar = (valor, objetivo, paso) =>
  valor < objetivo ? Math.min(valor + paso, objetivo) : Math.max(valor - paso, objetivo)

/** Dirección de `desde` a `hasta` (x, y de largo 1) y la distancia entre ellos. */
export const hacia = (desde, hasta) => {
  const dx = hasta.x - desde.x
  const dy = hasta.y - desde.y
  const distancia = Math.hypot(dx, dy)
  return distancia ? { x: dx / distancia, y: dy / distancia, distancia } : { x: 0, y: 0, distancia: 0 }
}

/** El mismo vector con largo 1 (o 0, 0): para direcciones. */
export const normalizar = ({ x, y }) => {
  const largo = Math.hypot(x, y)
  return largo ? { x: x / largo, y: y / largo } : { x: 0, y: 0 }
}
