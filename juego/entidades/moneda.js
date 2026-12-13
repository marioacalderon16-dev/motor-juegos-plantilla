/**
 * entidades/moneda.js — se recoge al pasar por encima (ver escenas/juego.js)
 */
export const crearMoneda = (m, pos) => m.mundo.crear({ tipo: 'moneda', pos, radio: 7, apariencia: { forma: 'estrella', color: '#fde047' } })
