/**
 * Control de plataformas para una entidad con `pos`, `vel` y `caja` (el plugin «mapa» la
 * hace chocar y le deja `contacto.suelo`).
 *   m.cadaPaso((dt) => moverPlataformero(heroe, CONTROL, { x: m.ejeX.peek(), salto: m.pulsada('Space', 'ArrowUp', 'KeyW') }, dt))
 *
 * CONTROL (px y segundos):
 *   velocidad          velocidad máxima corriendo
 *   aceleracion        cuánto gana por segundo en el suelo (frenado: cuánto pierde al soltar)
 *   aceleracionAire    lo mismo en el aire (frenadoAire)
 *   gravedad           hacia abajo; gravedadCaida multiplica al caer (saltos menos flotantes)
 *   caidaMax           velocidad máxima de caída
 *   altura             altura del salto completo
 *   corteSalto         al soltar el salto mientras sube, la velocidad se queda en esta fracción
 *   coyote             margen para saltar tras dejar el borde
 *   buffer             un salto pulsado justo antes de tocar el suelo también vale
 *   saltosExtra        saltos en el aire (1 = doble salto)
 */
export const CONTROL = {
  velocidad: 220,
  aceleracion: 1800,
  frenado: 2200,
  aceleracionAire: 1200,
  frenadoAire: 600,
  gravedad: 1400,
  gravedadCaida: 1.6,
  caidaMax: 700,
  altura: 96,
  corteSalto: 0.45,
  coyote: 0.1,
  buffer: 0.12,
  saltosExtra: 0,
}

const acercar = (v, objetivo, paso) => (v < objetivo ? Math.min(objetivo, v + paso) : Math.max(objetivo, v - paso))

export function moverPlataformero(e, c, { x = 0, salto = false }, dt) {
  const s = (e.plataformero ??= { coyote: 0, buffer: 0, saltos: 0, subiendo: false, antes: false })
  const suelo = !!e.contacto?.suelo

  s.coyote = suelo ? c.coyote : s.coyote - dt
  if (suelo) s.saltos = 0
  s.buffer = salto && !s.antes ? c.buffer : s.buffer - dt
  s.antes = salto

  // Horizontal: acelera hacia la velocidad pedida, o frena si no se pulsa nada
  const objetivo = x * c.velocidad
  const fuerza = suelo ? (x ? c.aceleracion : c.frenado) : x ? c.aceleracionAire : c.frenadoAire
  e.vel.x = acercar(e.vel.x, objetivo, fuerza * dt)
  if (x) e.mira = Math.sign(x)

  // Salto: desde el suelo (o con coyote) o, si quedan, en el aire
  if (s.buffer > 0 && (s.coyote > 0 || s.saltos < c.saltosExtra)) {
    if (s.coyote <= 0) s.saltos++
    e.vel.y = -Math.sqrt(2 * c.gravedad * c.altura)
    s.buffer = s.coyote = 0
    s.subiendo = true
  }
  // Salto variable: soltar pronto corta la subida
  if (s.subiendo && !salto && e.vel.y < 0) {
    e.vel.y *= c.corteSalto
    s.subiendo = false
  }
  if (e.vel.y >= 0) s.subiendo = false

  const g = c.gravedad * (e.vel.y > 0 ? c.gravedadCaida : 1)
  e.vel.y = Math.min(c.caidaMax, e.vel.y + g * dt)
}
