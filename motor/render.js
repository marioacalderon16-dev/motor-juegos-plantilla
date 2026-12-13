/**
 * motor/render.js
 *
 * Dibujo automático en cada fotograma:
 *   fondo → capas 'debajo' → [vista: dibujos del mundo → entidades → capas 'mundo'] → capas 'encima' → velo → pausa
 *   Lo que va entre corchetes se desplaza con la vista (p. ej. el plugin cámara); el resto queda fijo.
 *   Si la vista es null (p. ej. el plugin «tres» dibuja el mundo en 3D), esa parte no se dibuja en 2D.
 *
 *   apariencia: { forma: 'circulo' | 'caja' | 'estrella' | 'poligono', color, puntos?, detalle? }
 *     sin forma: 'caja' si la entidad tiene caja, si no 'circulo'
 *     puntos y detalle van en unidades de `radio` (o media caja); detalle se voltea con `mira`
 *   dibujo: (lienzo, e, { t, opacidad, giro }) => …   dibujo propio de la entidad (t: segundos de juego)
 *   sombra: radio        elipse oscura bajo sus pies (debajo de todas las entidades)
 *   capa: n              las de capa mayor van encima (0 por defecto); en la misma capa, la de más
 *                        abajo tapa a la de arriba (orden por altura)
 *   parpadeo: 'nombre'   parpadea mientras tiempos[nombre] > 0
 *   vida + vidaMax       se desvanece al acabarse
 *
 * Los plugins pueden dibujar otros componentes (registros.dibujantes), por ejemplo `sprite`.
 */

import { onCleanup } from './senales.js'
import { dibujarFallo } from './errores.js'

export function crearRender({ lienzo, mundo, tiempo, pausado, cadaFotograma, fondo, velo, registros, fallo }) {
  const capas = { debajo: new Set(), mundo: new Set(), encima: new Set() }

  const oculta = (e) => e.parpadeo && e.tiempos?.[e.parpadeo] > 0 && Math.floor(tiempo.peek() * 10) % 2 === 0

  const dibujarForma = (e, opciones) => {
    const a = e.apariencia
    const { x, y } = e.pos
    const r = e.radio ?? (e.caja ? Math.min(e.caja.ancho, e.caja.alto) / 2 : 4)
    const forma = a.forma ?? (e.caja ? 'caja' : 'circulo')

    if (forma === 'caja') {
      const { ancho, alto } = e.caja ?? { ancho: r * 2, alto: r * 2 }
      lienzo.rect(x - ancho / 2, y - alto / 2, ancho, alto, a.color, { opacidad: opciones.opacidad })
    } else if (forma === 'estrella') lienzo.estrella(x, y, r, a.color, opciones)
    else if (forma === 'poligono') lienzo.forma(x, y, a.puntos.map(([px, py]) => [px * r, py * r]), a.color, opciones)
    else lienzo.circulo(x, y, r, a.color, opciones)

    // El detalle se voltea con `mira` y gira con la entidad
    const mira = e.mira ?? 1
    const [sen, cos] = [Math.sin(opciones.giro), Math.cos(opciones.giro)]
    for (const d of a.detalle ?? []) {
      const dx = d.x * mira * r
      const dy = d.y * r
      lienzo.circulo(x + dx * cos - dy * sen, y + dx * sen + dy * cos, d.r * r, d.color, opciones)
    }
  }

  const sombra = (e) => {
    const { ctx } = lienzo
    ctx.save()
    ctx.globalAlpha = 0.35
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.ellipse(e.pos.x, e.pos.y + (e.caja?.alto ?? e.radio ?? 0) / 2, e.sombra, e.sombra * 0.4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // Por capa y, dentro de la capa, por altura
  const enOrden = (a, b) => (a.capa ?? 0) - (b.capa ?? 0) || (a.pos?.y ?? 0) - (b.pos?.y ?? 0)

  const dibujarEntidad = (e) => {
    if (!e.pos || oculta(e)) return
    const opciones = { giro: e.giro ?? 0, opacidad: e.vidaMax ? Math.max(0, e.vida / e.vidaMax) : 1 }
    if (e.dibujo) return e.dibujo(lienzo, e, { ...opciones, t: tiempo.peek() })
    for (const [componente, dibujar] of registros.dibujantes) {
      if (e[componente]) return dibujar(e, opciones)
    }
    if (e.apariencia) dibujarForma(e, opciones)
  }

  cadaFotograma(() => {
    lienzo.limpiar(fondo)
    if (fallo?.peek()) return dibujarFallo(lienzo, fallo.peek())
    if (registros.antesDeDibujar.some((fn) => fn())) return
    capas.debajo.forEach((fn) => fn())

    const vista = registros.vista()
    if (vista) {
      lienzo.ctx.save()
      lienzo.ctx.translate(-Math.round(vista.x), -Math.round(vista.y))
      registros.dibujosMundo.forEach((fn) => fn(vista))
      const entidades = mundo.entidades.peek().toSorted(enOrden)
      for (const e of entidades) if (e.sombra && e.pos && !oculta(e)) sombra(e)
      entidades.forEach(dibujarEntidad)
      capas.mundo.forEach((fn) => fn())
      lienzo.ctx.restore()
    }

    capas.encima.forEach((fn) => fn())
    registros.dibujosEncima.forEach((fn) => fn())
    if (velo.peek()) lienzo.rect(0, 0, lienzo.ancho, lienzo.alto, '#000', { opacidad: velo.peek() })
    if (pausado.peek()) {
      lienzo.rect(0, 0, lienzo.ancho, lienzo.alto, '#000', { opacidad: 0.55 })
      lienzo.titulo('PAUSA', lienzo.alto / 2, { tamano: 40 })
    }
  })

  /**
   * Añade una capa de dibujo ('debajo', 'mundo' o 'encima'); si se crea dentro de una escena, se quita al salir.
   * 'mundo' usa coordenadas del mundo (se mueve con la vista); las otras, de pantalla.
   */
  const dibujar = (fn, { capa = 'encima' } = {}) => {
    capas[capa].add(fn)
    onCleanup(() => capas[capa].delete(fn))
  }

  return { dibujar }
}
