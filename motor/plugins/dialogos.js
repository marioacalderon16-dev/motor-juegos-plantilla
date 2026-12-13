/**
 * motor/plugins/dialogos.js  —  plugin «dialogos»
 *
 *   m.decir('Hola.')
 *   m.decir(['Hola.', '¿Me ayudas?'], {
 *     quien: 'Marta',
 *     opciones: [{ texto: 'Sí', alElegir: () => … }, { texto: 'No' }],
 *     alTerminar: () => …,
 *   })
 *
 * Abre una ventana de texto encima del juego (lo congela) que escribe letra a letra.
 * Espacio, Intro o E avanzan (o completan la línea); con opciones, ↑ ↓ eligen
 * (o 1, 2, 3…) y Espacio confirma. Con el plugin «raton», un clic también avanza.
 */

const ESTILO = { fondo: '#020617', borde: '#475569', texto: '#e2e8f0', nombre: '#fde047', opcion: '#94a3b8', elegida: '#fde047' }
const LETRAS_POR_SEGUNDO = 45

// Parte un texto en líneas que caben en `ancho` px
const partir = (ctx, texto, ancho) => {
  const lineas = []
  let actual = ''
  for (const palabra of texto.split(' ')) {
    const prueba = actual ? `${actual} ${palabra}` : palabra
    if (ctx.measureText(prueba).width > ancho && actual) {
      lineas.push(actual)
      actual = palabra
    } else actual = prueba
  }
  if (actual) lineas.push(actual)
  return lineas
}

function escenaDialogo(m, { lineas, quien, opciones = [], alTerminar }) {
  const { lienzo } = m
  const ctx = lienzo.ctx
  let indice = 0
  let letras = 0
  let elegida = 0
  const actual = () => lineas[indice]
  const completa = () => letras >= actual().length
  const esUltima = () => indice === lineas.length - 1

  m.cadaPaso((dt) => (letras = Math.min(actual().length, letras + LETRAS_POR_SEGUNDO * dt)))

  const terminar = (opcion) => {
    m.cerrar()
    opcion?.alElegir?.()
    alTerminar?.(opcion)
  }

  const avanzar = () => {
    if (!completa()) return (letras = actual().length)
    if (!esUltima()) {
      indice++
      letras = 0
      return
    }
    terminar(opciones[elegida])
  }

  m.alPulsar(['Space', 'Enter', 'KeyE'], avanzar)
  m.alClicar?.(avanzar)
  m.alPulsar(['ArrowUp', 'KeyW'], () => (elegida = (elegida + opciones.length - 1) % Math.max(1, opciones.length)))
  m.alPulsar(['ArrowDown', 'KeyS'], () => (elegida = (elegida + 1) % Math.max(1, opciones.length)))
  opciones.forEach((opcion, i) =>
    m.alPulsar(`Digit${i + 1}`, () => {
      if (esUltima() && completa()) terminar(opcion)
    }),
  )

  m.dibujar(() => {
    const mostrarOpciones = esUltima() && completa() && opciones.length
    const alto = 130 + (mostrarOpciones ? opciones.length * 26 : 0)
    const [x, y, w] = [40, lienzo.alto - alto - 30, lienzo.ancho - 80]
    lienzo.rect(x - 2, y - 2, w + 4, alto + 4, ESTILO.borde)
    lienzo.rect(x, y, w, alto, ESTILO.fondo, { opacidad: 0.95 })
    if (quien) lienzo.texto(quien, x + 20, y + 30, { tamano: 16, color: ESTILO.nombre })

    ctx.font = '600 18px system-ui, sans-serif'
    partir(ctx, actual().slice(0, Math.floor(letras)), w - 40).forEach((linea, i) =>
      lienzo.texto(linea, x + 20, y + (quien ? 60 : 40) + i * 24, { tamano: 18, color: ESTILO.texto }),
    )

    if (mostrarOpciones) {
      opciones.forEach((opcion, i) =>
        lienzo.texto(`${i === elegida ? '▸' : ' '} ${i + 1}. ${opcion.texto}`, x + 30, y + 120 + i * 26, {
          tamano: 17,
          color: i === elegida ? ESTILO.elegida : ESTILO.opcion,
        }),
      )
    } else if (completa()) {
      lienzo.texto(esUltima() ? '■' : '▸', x + w - 26, y + alto - 16, { tamano: 14, color: ESTILO.opcion })
    }
  })
}

export const dialogos = () => ({
  nombre: 'dialogos',
  instalar({ motor, escena }) {
    escena('dialogo', escenaDialogo)
    return {
      decir: (lineas, opciones = {}) => motor.abrir('dialogo', { lineas: [].concat(lineas), ...opciones }),
    }
  },
})
