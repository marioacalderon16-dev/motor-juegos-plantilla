/**
 * motor/plugins/cenital.js  —  plugin «cenital»
 *
 *   control: { x, y }   las flechas/WASD dan esa velocidad en cada eje (vista desde arriba)
 *   control: { x, y, relativo: true, giro: 2.6 }   como en primera persona, según `e.rumbo` (rad, 0 = derecha):
 *     W/S (o ↑ ↓) avanzan y retroceden, A/D van de lado y ← → giran `giro` rad/s
 *     (`relativo` se puede cambiar en cualquier momento)
 */

export const cenital = () => ({
  nombre: 'cenital',
  instalar({ motor, sistema }) {
    const controlados = motor.mundo.consulta('control', 'vel')
    const tecla = (code) => (motor.pulsada?.(code) ? 1 : 0)
    sistema('entrada', (dt) => {
      for (const e of controlados.peek()) {
        const c = e.control
        if (!c.relativo) {
          e.vel.x = motor.ejeX.peek() * c.x
          e.vel.y = motor.ejeY.peek() * c.y
          continue
        }
        e.rumbo = (e.rumbo ?? 0) + (tecla('ArrowRight') - tecla('ArrowLeft')) * (c.giro ?? 2.6) * dt
        const avance = -motor.ejeY.peek()
        const lado = tecla('KeyD') - tecla('KeyA')
        const [cos, sen] = [Math.cos(e.rumbo), Math.sin(e.rumbo)]
        // Delante = (cos, sen); a la derecha = (-sen, cos) (la y crece hacia abajo)
        e.vel.x = (cos * avance - sen * lado) * c.x
        e.vel.y = (sen * avance + cos * lado) * c.y
      }
    })
  },
})
