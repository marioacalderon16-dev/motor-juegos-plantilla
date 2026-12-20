import test from 'node:test'
import assert from 'node:assert/strict'
import { crearMotor, crearBucle, signal, computed, effect, alFallar } from '../motor/index.js'
import { crearMapa, moverConMapa, mapa } from '../motor/plugins/mapa.js'

test('Detener dentro de un paso cancela los demás pasos y fotogramas', () => {
  const cola = new Set()
  const b = crearBucle({
    ahora: () => 0,
    raf: (fn) => {
      cola.add(fn)
      return fn
    },
    caf: (fn) => cola.delete(fn),
  })
  b.cadaPaso(b.detener)
  b.iniciar()
  const [primero] = cola
  cola.delete(primero)
  primero(100)
  assert.equal(cola.size, 0)
  assert.equal(b.paso.peek().n, 1)
})

test('La pausa descarta los pasos pendientes y permite reanudar', () => {
  const b = crearBucle()
  const quitar = b.cadaPaso(() => b.pausado.set(true))
  b.avanzar(0.1)
  assert.equal(b.paso.peek().n, 1)
  quitar()
  b.alternarPausa()
  b.avanzar(1 / 60)
  assert.equal(b.paso.peek().n, 2)
})

function caja(x, y, vx, vy) {
  return { pos: { x, y }, vel: { x: vx, y: vy }, caja: { ancho: 8, alto: 8 } }
}

for (const [lado, filas, entidad, destino] of [
  ['derecha', ['.#.'], caja(8, 8, 1920, 0), [12, 8]],
  ['izquierda', ['.#.'], caja(40, 8, -1920, 0), [36, 8]],
  ['suelo', ['.', '#', '.'], caja(8, 8, 0, 1920), [8, 12]],
  ['techo', ['.', '#', '.'], caja(8, 40, 0, -1920), [8, 36]],
]) {
  test('La caja rápida se detiene al tocar ' + lado, () => {
    moverConMapa(entidad, 1 / 60, crearMapa(filas, { tam: 16 }))
    assert.deepEqual(entidad.pos, { x: destino[0], y: destino[1] })
    assert.equal(entidad.contacto[lado], true)
    assert.deepEqual(entidad.vel, { x: 0, y: 0 })
    if (lado === 'techo') assert.equal(entidad.contacto.techoEn.f, 1)
  })
}

test('Una plataforma deja subir y detiene la caída antes del suelo', () => {
  const nivel = crearMapa(['.', '=', '.', '#'], { tam: 16 })
  const e = caja(8, 40, 0, -1920)
  moverConMapa(e, 1 / 60, nivel)
  assert.equal(e.pos.y, 8)
  e.vel.y = 2880
  moverConMapa(e, 1 / 60, nivel)
  assert.equal(e.pos.y, 12)
})

test('La caja rápida se detiene ante el bloqueante más cercano', () => {
  const e = caja(8, 8, 2880, 0)
  const bloques = [40, 24].map(x => ({ ...caja(x, 8, 0, 0), bloquea: true }))
  moverConMapa(e, 1 / 60, crearMapa(['....'], { tam: 16 }), [], bloques)
  assert.equal(e.pos.x, 16)
})

test('Un computed fallido avisa al manejador, deja correr otros efectos y se recupera', t => {
  const s = signal(0)
  const error = new Error('fallo de prueba')
  const errores = []
  const valores = []
  let ultimo
  t.after(alFallar(e => errores.push(e)))
  const c = computed(() => {
    if (s() === 1) throw error
    return s()
  })
  t.after(effect(() => { valores.push(c()) }))
  t.after(effect(() => { ultimo = s() }))
  assert.doesNotThrow(() => s.set(1))
  assert.deepEqual(errores, [error])
  assert.equal(ultimo, 1)
  s.set(2)
  assert.deepEqual(valores, [0, 2])
})

// Solo necesitamos los eventos de visibilidad y un lienzo sin salida gráfica.
function iniciar(t, plugins = []) {
  const entorno = {
    window: new EventTarget(),
    document: new EventTarget(),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  }
  const previos = Object.getOwnPropertyDescriptors(globalThis)
  Object.assign(globalThis, entorno)
  let m
  t.after(() => {
    m?.destruir()
    for (const k of Object.keys(entorno)) {
      if (previos[k]) Object.defineProperty(globalThis, k, previos[k])
      else delete globalThis[k]
    }
  })
  const ctx = new Proxy({}, { get: () => () => {} })
  m = crearMotor({ canvas: { style: {}, getContext: () => ctx }, plugins })
  return m
}

for (const manual of [true, false]) {
  test('Volver a la pestaña restaura la pausa previa (' + manual + ')', t => {
    const m = iniciar(t)
    if (manual) m.alternarPausa()
    for (const hidden of [true, false]) {
      document.hidden = hidden
      document.dispatchEvent(new Event('visibilitychange'))
      assert.equal(m.pausado.peek(), hidden || manual)
    }
  })
}

test('Una entidad con solido falso se mueve una sola vez y no sirve de plataforma', t => {
  const m = iniciar(t, [mapa()])
  m.cargarMapa(['....'])
  const e = m.mundo.crear({ ...caja(20, 20, 60, 0), solido: false })
  const otra = m.mundo.crear(caja(20, 10, 0, 240))
  m.avanzar(1 / 60)
  assert.equal(e.pos.x, 21)
  assert.equal(otra.pos.y, 14)
  assert.equal(otra.sobre, null)
  assert.equal(m.fallo.peek(), null)
})
