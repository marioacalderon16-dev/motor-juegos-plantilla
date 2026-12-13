/**
 * juegos/editor-mapas/prueba.js — abre el mapa del editor en el motor con un héroe que se mueve
 */

import { crearMotor } from '@motor'
import { mapa, cenital } from '@motor/plugins'

const TAM = 40
let motor = null

export const pruebaAbierta = () => motor !== null

export function probar({ paleta, celdas, suelo }) {
  cerrarPrueba()
  const filas = celdas.map((fila) => fila.join(''))
  const de = (tipo) => paleta.filter((s) => s.tipo === tipo)
  const colores = Object.fromEntries(paleta.map((s) => [s.ch, s.tipo === 'suelo' || s.tipo === 'solido' ? s.color : suelo]))
  const solidos = de('solido').map((s) => s.ch).join('')

  const leyenda = Object.fromEntries(
    de('entidad').map((s) => [
      s.ch,
      (pos) => m.mundo.crear({ tipo: s.nombre, pos, caja: { ancho: 28, alto: 28 }, bloquea: true, apariencia: { color: s.color } }),
    ]),
  )
  // El héroe sale del inicio o, si no hay, de la primera casilla libre
  const inicio = de('inicio')[0]?.ch
  const buscar = (vale) => {
    for (const [f, fila] of celdas.entries()) for (const [c, ch] of fila.entries()) if (vale(ch)) return { c, f }
  }
  const salida = buscar((ch) => ch === inicio) ?? buscar((ch) => !solidos.includes(ch) && !leyenda[ch]) ?? { c: 1, f: 1 }

  let m = null

  const lienzo = document.createElement('canvas')
  const capa = document.getElementById('prueba')
  capa.firstElementChild.prepend(lienzo)
  capa.classList.add('abierta')

  motor = crearMotor({
    canvas: lienzo,
    ancho: filas[0].length * TAM,
    alto: filas.length * TAM,
    fondo: '#000',
    teclaPausa: null,
    plugins: [mapa(), cenital()],
    inicial: 'prueba',
    escenas: {
      prueba(escena) {
        m = escena
        m.cargarMapa(filas, { tam: TAM, solidos, colores, leyenda })
        m.mundo.crear({
          tipo: 'heroe',
          pos: { x: salida.c * TAM + TAM / 2, y: salida.f * TAM + TAM / 2 },
          vel: { x: 0, y: 0 },
          caja: { ancho: 24, alto: 24 },
          control: { x: 180, y: 180 },
          apariencia: { color: '#fde047' },
        })
      },
    },
  })
}

export function cerrarPrueba() {
  if (!motor) return
  motor.destruir()
  motor = null
  document.getElementById('prueba').classList.remove('abierta')
  document.querySelector('#prueba canvas')?.remove()
}
