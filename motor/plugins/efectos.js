/**
 * motor/plugins/efectos.js  —  plugin «efectos»
 *
 * Efectos de pantalla que dan impacto a los golpes (valen en 2D y en 3D):
 *
 *   m.sacudir(intensidad = 8, duracion = 0.3)   la pantalla tiembla y se calma poco a poco
 *   m.destello(color = '#fff', duracion = 0.15) un fogonazo de color que se desvanece
 *   m.parada(duracion = 0.07)                   congela el juego un instante (sin pantalla de pausa)
 *   m.camaraLenta(factor = 0.3, duracion = 1)   el tiempo va más despacio y luego vuelve a la normalidad
 *
 * Usan el tiempo real de los fotogramas, no el simulado: así la parada y la cámara lenta
 * terminan aunque el juego esté congelado. Sacudir mueve el lienzo entero (o el contenedor
 * del 3D), por eso no toca la lógica ni la cámara.
 * Guía: docs/plugins.md
 */

export const efectos = () => ({
  nombre: 'efectos',
  instalar({ motor, dibujarEncima }) {
    const { lienzo } = motor
    const temblor = { intensidad: 0, restante: 0, total: 0 }
    const fogonazo = { color: '#fff', restante: 0, total: 0 }
    const tiempo = { restante: 0, alAcabar: null }

    // En 3D el lienzo 2D va dentro del contenedor del plugin «tres»: se mueve todo junto
    const objetivo = () => lienzo.canvas?.closest?.('[data-tres]') ?? lienzo.canvas

    motor.cadaFotograma((dt) => {
      if (temblor.restante > 0) {
        temblor.restante = Math.max(0, temblor.restante - dt)
        const fuerza = temblor.intensidad * (temblor.restante / temblor.total) // se calma
        const [x, y] = temblor.restante ? [(Math.random() * 2 - 1) * fuerza, (Math.random() * 2 - 1) * fuerza] : [0, 0]
        const el = objetivo()
        if (el?.style) el.style.transform = temblor.restante ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : ''
      }
      if (fogonazo.restante > 0) fogonazo.restante = Math.max(0, fogonazo.restante - dt)
      if (tiempo.restante > 0) {
        tiempo.restante -= dt
        if (tiempo.restante <= 0) {
          motor.velocidad.set(1)
          tiempo.alAcabar?.()
        }
      }
    })

    dibujarEncima(() => {
      if (fogonazo.restante <= 0) return
      lienzo.rect(0, 0, lienzo.ancho, lienzo.alto, fogonazo.color, { opacidad: 0.7 * (fogonazo.restante / fogonazo.total) })
    })

    const sacudir = (intensidad = 8, duracion = 0.3) => {
      // Un temblor nuevo no apaga uno más fuerte que esté en marcha
      if (temblor.restante > 0 && temblor.intensidad * (temblor.restante / temblor.total) > intensidad) return
      Object.assign(temblor, { intensidad, restante: duracion, total: duracion })
    }
    const destello = (color = '#fff', duracion = 0.15) => Object.assign(fogonazo, { color, restante: duracion, total: duracion })
    const cambiarTiempo = (velocidad, duracion) => {
      motor.velocidad.set(velocidad)
      tiempo.restante = duracion
    }

    return {
      sacudir,
      destello,
      parada: (duracion = 0.07) => cambiarTiempo(0, duracion),
      camaraLenta: (factor = 0.3, duracion = 1) => cambiarTiempo(factor, duracion),
    }
  },
})
