/**
 * main.js — arranca el juego: plugins del motor y escenas
 *
 * No hace falta tocarlo salvo para añadir un plugin o una escena nueva.
 * Las escenas están en escenas/, las entidades en entidades/ y los datos en datos/.
 */

import { crearMotor } from '@motor'
import { mapa, cenital, camara, efectos, sonido } from '@motor/plugins'
import { ANCHO, ALTO, FONDO } from './config.js'
import { titulo } from './escenas/titulo.js'
import { juego } from './escenas/juego.js'
import { fin } from './escenas/fin.js'

crearMotor({
  canvas: '#lienzo',
  ancho: ANCHO,
  alto: ALTO,
  fondo: FONDO,
  plugins: [mapa(), cenital(), camara(), efectos(), sonido()],
  escenas: { titulo, juego, fin },
  inicial: 'titulo',
})
