/**
 * juegos/taller/fuentes.js — lee lo último que se guardó en cada herramienta (localStorage)
 * y, si falta, da una muestra. Cada fuente dice de dónde salió para enseñarlo en la página.
 */

import { caballero } from '../colisiones/muestra.js'

const leer = (clave) => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null')
  } catch {
    return null
  }
}

// Mismas filas que el mapa de muestra del diseñador de luces, con enemigos, un cofre y la salida
const MAPA_MUESTRA = {
  paleta: [
    { ch: '#', nombre: 'muro', color: '#44403c', tipo: 'solido' },
    { ch: '.', nombre: 'suelo', color: '#78716c', tipo: 'suelo' },
    { ch: '@', nombre: 'inicio', color: '#38bdf8', tipo: 'inicio' },
    { ch: 'C', nombre: 'cofre', color: '#b45309', tipo: 'entidad' },
    { ch: 'E', nombre: 'enemigo', color: '#dc2626', tipo: 'entidad' },
  ],
  filas: [
    '################',
    '#.@....#.....E.#',
    '#......#.......#',
    '#..............#',
    '#....C.#...E...#',
    '####.###########',
    '#..............#',
    '#....E.....E...#',
    '#..............#',
    '################',
  ],
}

const DIALOGO_MUESTRA = {
  inicio: 'cofre',
  nodos: {
    cofre: { lineas: ['Un cofre viejo. Dentro hay una nota:', '«Los guardianes no soportan el acero.»'], opciones: [{ texto: 'Guardar la nota', ir: 'fin', fija: 'nota' }, { texto: 'Dejarla', ir: '' }] },
    fin: { lineas: ['Te guardas la nota.'] },
  },
}

const CHISPAS = { ritmo: 0, rafaga: 24, vida: [0.2, 0.5], velocidad: [80, 200], angulo: -90, apertura: 360, gravedad: 300, viento: 0, friccion: 2, area: 2, tam: [4, 1], color: ['#fef08a', '#f97316'], opacidad: [1, 0], forma: 'chispa', mezcla: 'suma', max: 300 }

export function cargarFuentes() {
  const f = {}

  const mapaGuardado = leer('editor-mapas')
  f.mapa = mapaGuardado
    ? { origen: 'editor', paleta: mapaGuardado.paleta, filas: mapaGuardado.celdas.map((fila) => fila.join('')) }
    : { origen: 'muestra', ...MAPA_MUESTRA }

  const sprite = leer('editor-sprites')
  f.sprite = sprite ? { origen: 'editor', datos: sprite } : { origen: 'muestra', datos: caballero() }

  // Las cajas solo valen si se hicieron para este mismo sprite (mismo origen y fotogramas)
  const col = leer('editor-colisiones')
  const valen = col && col.origen === f.sprite.origen && col.cajas.fotogramas.length === f.sprite.datos.fotogramas.length
  f.cajas = valen ? { origen: 'editor', datos: col.cajas } : { origen: 'automáticas', datos: cajasAutomaticas(f.sprite.datos) }

  // Las luces se colocaron sobre un mapa: solo valen sobre ese mismo mapa
  const luces = leer('disenador-luces')
  f.luces = luces && luces.origen === f.mapa.origen ? { ...luces, origen: 'editor' } : { origen: 'ninguna', ambiente: { oscuridad: 0.75, color: '#06040c' }, luces: [] }

  const particulas = Object.entries(leer('editor-particulas') ?? {})
  f.particulas = particulas.length ? { origen: 'editor', nombre: particulas[0][0], datos: particulas[0][1] } : { origen: 'muestra', nombre: 'chispas', datos: CHISPAS }

  const sonidos = Object.entries(leer('disenador-sonidos') ?? {})
  f.sonido = sonidos.length ? { origen: 'editor', nombre: sonidos[0][0], datos: sonidos[0][1] } : { origen: 'motor', nombre: 'golpe', datos: 'golpe' }

  const dialogo = leer('editor-dialogos')
  f.dialogo = dialogo ? { origen: 'editor', datos: dialogo } : { origen: 'muestra', datos: DIALOGO_MUESTRA }

  const cine = leer('editor-cinematicas')
  f.cinematica = cine?.pasos?.length ? { origen: 'editor', datos: cine } : { origen: 'ninguna', datos: null }

  return f
}

// Sin cajas del editor: choque y cuerpo del tamaño del dibujo, golpe delante en la 2.ª mitad
function cajasAutomaticas(sprite) {
  const [w, h] = [sprite.ancho, sprite.alto]
  const cuerpo = { x: -Math.round(w * 0.3), y: -Math.round(h * 0.4), ancho: Math.round(w * 0.6), alto: Math.round(h * 0.8) }
  const n = sprite.fotogramas.length
  return {
    fps: sprite.fps ?? 8,
    choque: cuerpo,
    fotogramas: sprite.fotogramas.map((_, i) => ({
      cuerpo: [cuerpo],
      golpe: n === 1 || i >= n / 2 ? [{ x: Math.round(w * 0.2), y: -Math.round(h * 0.2), ancho: Math.round(w * 0.5), alto: Math.round(h * 0.4) }] : [],
    })),
  }
}
