/**
 * escenas/juego.js — la partida: carga el mapa, crea las entidades y aplica las reglas
 *
 * Reglas: tocar un enemigo quita una vida; recoger todas las monedas gana; sin vidas, pierde.
 */
import { TAM, MAPA, COLORES } from '../datos/mapa.js'
import { CAMARA } from '../datos/camara.js'
import { HEROE } from '../datos/heroe.js'
import { crearHeroe } from '../entidades/heroe.js'
import { crearEnemigo, moverEnemigos } from '../entidades/enemigo.js'
import { crearMoneda } from '../entidades/moneda.js'
import { dibujarHud } from '../interfaz/hud.js'

export function juego(m) {
  m.mundo.vaciar()
  const partida = { vidas: HEROE.vidas, invulnerable: 0, monedas: 0, total: 0 }
  let heroe = null

  // Cada carácter del mapa que no es muro ni suelo crea una entidad
  m.cargarMapa(MAPA, {
    tam: TAM,
    solidos: '#',
    colores: COLORES,
    leyenda: {
      '@': (pos) => (heroe = crearHeroe(m, pos)),
      E: (pos) => crearEnemigo(m, pos, 'guardia'),
      C: (pos) => crearMoneda(m, pos),
    },
  })
  partida.total = m.mundo.todas('moneda').length
  m.camara.seguir(heroe, CAMARA)

  const cerca = (e, distancia) => Math.hypot(e.pos.x - heroe.pos.x, e.pos.y - heroe.pos.y) < distancia

  m.cadaPaso((dt) => {
    partida.invulnerable -= dt
    moverEnemigos(m, heroe, dt)

    for (const e of m.mundo.todas('enemigo'))
      if (partida.invulnerable <= 0 && cerca(e, 20)) {
        partida.vidas--
        partida.invulnerable = 1.5
        m.camara.sacudir(0.6)
        m.sonar('golpe')
        if (partida.vidas <= 0) m.ir('fin', { gano: false }, { transicion: 0.6 })
      }

    for (const c of m.mundo.todas('moneda'))
      if (cerca(c, 16)) {
        m.mundo.eliminar(c)
        partida.monedas++
        m.sonar('moneda')
        if (partida.monedas === partida.total) m.ir('fin', { gano: true }, { transicion: 0.6 })
      }

    // Parpadea mientras es invulnerable
    heroe.apariencia.color = partida.invulnerable > 0 && Math.floor(partida.invulnerable * 10) % 2 ? '#ffffff' : HEROE.color
  })

  m.dibujar(() => dibujarHud(m.lienzo, partida), { capa: 'encima' })
}
