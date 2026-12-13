/**
 * interfaz/hud.js — lo que se ve fijo en pantalla durante la partida (vidas y monedas)
 *
 * Para una interfaz del editor de interfaz: pega INTERFAZ en datos/ y usa
 *   dibujarInterfaz(l, INTERFAZ, partida) de '../../herramientas/interfaz/interfaz.js' (herramienta «Editor de interfaz»)
 */
export function dibujarHud(l, partida) {
  l.panel(8, 8, 200, 28, { color: '#020617', opacidad: 0.7 })
  l.texto(`Vidas ${'♥'.repeat(Math.max(0, partida.vidas))}   Monedas ${partida.monedas}/${partida.total}`, 16, 27, { tamano: 13, color: '#e2e8f0' })
}
