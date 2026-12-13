/**
 * motor/plugins/inspector.js  —  plugin «inspector»
 *
 * Ayuda para desarrollar: con una tecla marca cada entidad con su tipo y, al pasar el ratón por
 * encima de una, muestra sus componentes y en qué archivo se creó. Quítalo de `plugins` para
 * desactivarlo del todo.
 *
 *   tipo: 'cofre'               (componente del juego) el nombre que muestra; si no, «entidad»
 *   tecla: 'KeyI'               (opción) enciende y apaga el inspector
 *   activo: false               (opción) si empieza encendido
 *
 *   m.inspector.activo()        señal: si está encendido
 *   m.inspector.alternar()      lo enciende o lo apaga
 *   m.inspector.info(e)         { tipo, id, archivo, componentes: { nombre: 'valor resumido' } }
 *   m.inspector.en({ x, y })    la entidad de encima en ese punto del mundo (o null)
 *
 * El archivo sale de la pila de llamadas al crear la entidad (el primero fuera de motor/):
 * con `vite` se ve el archivo real; en el build minificado, el del paquete.
 * Dibuja en pantalla con m.aPantalla; en 3D el ratón no apunta bien (usa coordenadas 2D).
 *
 * Guía: docs/plugins.md
 */

import { signal, onCleanup } from '../senales.js'
import { contiene } from '../mundo.js'
import { origenDe } from '../errores.js'

const OCULTOS = new Set(['id', 'tipo', 'eliminada'])

const resumir = (v) => {
  if (typeof v === 'function') return 'ƒ'
  if (typeof v === 'number') return String(Math.round(v * 100) / 100)
  if (v && typeof v === 'object' && 'x' in v && 'y' in v) return `${resumir(v.x)}, ${resumir(v.y)}`
  if (v && typeof v === 'object') return `{ ${Object.entries(v).map(([k, x]) => `${k}: ${resumir(x)}`).join(', ')} }`
  return String(v)
}

export const inspector = ({ tecla = 'KeyI', activo: alEmpezar = false } = {}) => ({
  nombre: 'inspector',
  instalar({ motor, dibujarEncima }) {
    const { mundo, lienzo } = motor
    const origenes = new WeakMap()
    const activo = signal(alEmpezar)
    let raton = null // en coordenadas de pantalla lógicas

    // Anota dónde se crea cada entidad
    const crear = mundo.crear
    mundo.crear = (componentes) => {
      const e = crear(componentes)
      origenes.set(e, origenDe(new Error().stack))
      return e
    }
    onCleanup(() => (mundo.crear = crear))

    const alternar = () => activo.set(!activo.peek())
    motor.alPulsar?.(tecla, alternar)

    const canvas = lienzo?.canvas
    if (canvas?.addEventListener) {
      const mover = (ev) => {
        const r = canvas.getBoundingClientRect()
        raton = { x: ((ev.clientX - r.left) * lienzo.ancho) / r.width, y: ((ev.clientY - r.top) * lienzo.alto) / r.height }
      }
      const salir = () => (raton = null)
      canvas.addEventListener('mousemove', mover)
      canvas.addEventListener('mouseleave', salir)
      onCleanup(() => {
        canvas.removeEventListener('mousemove', mover)
        canvas.removeEventListener('mouseleave', salir)
      })
    }

    const info = (e) => ({
      tipo: e.tipo ?? 'entidad',
      id: e.id,
      archivo: origenes.get(e) ?? '?',
      componentes: Object.fromEntries(Object.entries(e).filter(([k]) => !OCULTOS.has(k)).map(([k, v]) => [k, resumir(v)])),
    })

    const en = (punto) => mundo.entidades.peek().findLast((e) => e.pos && contiene(e, punto)) ?? null

    const mitades = (e) => (e.caja ? [e.caja.ancho / 2, e.caja.alto / 2] : [e.radio ?? 4, e.radio ?? 4])

    dibujarEncima(() => {
      if (!activo.peek() || !lienzo?.panel) return
      const v = motor.vista() ?? { x: 0, y: 0 }
      const elegida = raton && en({ x: raton.x + v.x, y: raton.y + v.y })

      for (const e of mundo.entidades.peek()) {
        if (!e.pos) continue
        const p = motor.aPantalla(e.pos)
        const [w, h] = mitades(e)
        lienzo.panel(p.x - w - 2, p.y - h - 2, w * 2 + 4, h * 2 + 4, { color: 'transparent', borde: e === elegida ? '#f472b6' : '#38bdf866', radio: 2 })
        lienzo.texto(e.tipo ?? `#${e.id}`, p.x, p.y + h + 13, { alinear: 'center', tamano: 10, color: '#7dd3fc' })
      }

      lienzo.texto(`inspector (${tecla.replace(/^Key/, '')})`, 8, lienzo.alto - 8, { tamano: 11, color: '#7dd3fc' })
      if (!elegida) return

      const d = info(elegida)
      const lineas = [`${d.tipo} #${d.id}`, d.archivo, ...Object.entries(d.componentes).map(([k, x]) => `${k}: ${x}`)]
      const ancho = Math.min(360, Math.max(...lineas.map((l) => l.length)) * 6.6 + 16)
      const alto = lineas.length * 15 + 10
      const x = Math.min(raton.x + 14, lienzo.ancho - ancho - 4)
      const y = Math.min(raton.y + 14, lienzo.alto - alto - 4)
      lienzo.panel(x, y, ancho, alto, { color: '#020617ee', borde: '#f472b6' })
      lineas.forEach((l, i) => {
        const color = i === 0 ? '#f9a8d4' : i === 1 ? '#94a3b8' : '#e2e8f0'
        lienzo.texto(l.length > 56 ? l.slice(0, 55) + '…' : l, x + 8, y + 18 + i * 15, { tamano: 11, color })
      })
    })

    return { inspector: { activo, alternar, info, en } }
  },
})
