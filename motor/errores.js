/**
 * motor/errores.js
 *
 * Errores claros: de dónde viene un error (el primer archivo fuera del motor) y la pantalla que
 * lo muestra cuando congela el juego.
 */

/**
 * «http://localhost:5196/juegos/demo/entidades/cofre.js?t=1:14:9» → «juegos/demo/entidades/cofre.js:14»
 * El primer archivo fuera del motor; si todo es del motor, el primero del motor; si no hay, «?».
 */
export const origenDe = (pila = '') => {
  const archivos = []
  for (const linea of pila.split('\n').slice(1)) {
    const r = /((?:https?|file):\/\/[^\s)]+?):(\d+):\d+\)?\s*$/.exec(linea)
    if (!r || r[1].includes('/node_modules/')) continue
    const ruta = r[1].replace(/^\w+:\/\/[^/]*\//, '').replace(/\?.*$/, '')
    archivos.push({ delMotor: /(^|\/)motor\//.test(ruta), texto: `${ruta.split('/').slice(-4).join('/')}:${r[2]}` })
  }
  return (archivos.find((a) => !a.delMotor) ?? archivos[0])?.texto ?? '?'
}

// Parte un texto en líneas de como mucho `max` caracteres
const partir = (texto, max) => texto.match(new RegExp(`.{1,${max}}(\\s|$)|\\S+`, 'g')) ?? ['']

/** Fondo rojo oscuro con el mensaje, dónde ocurrió y cómo seguir. */
export function dibujarFallo(lienzo, { error, escena }) {
  const { ancho, alto } = lienzo
  const max = Math.floor((ancho - 48) / 8)
  lienzo.rect(0, 0, ancho, alto, '#1c0a0a')
  const lineas = [
    [`Error${escena ? ` en la escena «${escena}»` : ''}`, '#fca5a5', 18],
    ...partir(String(error?.message ?? error), max).map((l) => [l.trim(), '#fee2e2', 14]),
    [origenDe(error?.stack), '#fdba74', 13],
    ['', '', 0],
    ['Guarda un archivo para recargar la escena (detalles en la consola)', '#a8a29e', 12],
  ]
  let y = 48
  for (const [texto, color, tamano] of lineas) {
    if (texto) lienzo.texto(texto, 24, y, { color, tamano })
    y += tamano + 10
  }
}
