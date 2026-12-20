import test from 'node:test'
import assert from 'node:assert/strict'
import { crearMundo, signal } from '../motor/index.js'
import { crearRender } from '../motor/render.js'

function escena() {
  const mundo = crearMundo()
  const vista = { x: 0, y: 0 }
  const trazos = []
  const pila = []
  const ctx = {
    fillStyle: 'inicial',
    globalAlpha: 0.5,
    save() { pila.push([this.fillStyle, this.globalAlpha]) },
    restore() { [this.fillStyle, this.globalAlpha] = pila.pop() },
    translate() {},
    beginPath() {},
    arc(x) { trazos.push([this.fillStyle, x]) },
    fill() {},
    fillRect(x) { trazos.push([this.fillStyle, x]) },
  }
  const registros = {
    dibujantes: [], antesDeDibujar: [], dibujosMundo: [], dibujosEncima: [], vista: () => vista,
  }
  let pintar
  crearRender({
    mundo, registros, tiempo: signal(0), pausado: signal(false), velo: signal(0),
    lienzo: { ancho: 100, alto: 100, ctx, limpiar: () => { trazos.length = 0 } },
    cadaFotograma: fn => { pintar = fn },
  })
  const bola = (x, y, color) => mundo.crear({ pos: { x, y }, radio: 4, apariencia: { color } })
  return { mundo, vista, registros, pintar, bola, ctx, trazos }
}

test('El recorte incluye los bordes y responde a la cámara en cada fotograma', () => {
  const { bola, vista, pintar, trazos } = escena()
  bola(-3, 50, '#f00')
  bola(105, 50, '#0f0')
  bola(50, 106, '#00f')
  pintar()
  assert.deepEqual(trazos, [['#f00', -3]])
  vista.x = 10
  pintar()
  assert.deepEqual(trazos, [['#0f0', 105]])
})

test('El orden se actualiza al cambiar la altura, capa o identidad, con empates estables', () => {
  const { mundo, pintar, bola, trazos } = escena()
  const a = bola(1, 20, '#aaa')
  const b = bola(2, 10, '#bbb')
  const orden = () => {
    pintar()
    return trazos.map(t => t[1])
  }
  assert.deepEqual(orden(), [2, 1])
  assert.deepEqual(orden(), [2, 1])
  a.pos.y = 10
  assert.deepEqual(orden(), [1, 2])
  a.capa = 1
  assert.deepEqual(orden(), [2, 1])
  mundo.eliminar(b)
  bola(3, 10, '#ccc')
  assert.deepEqual(orden(), [3, 1])
  mundo.vaciar()
  assert.deepEqual(orden(), [])
})

test('Los dibujos propios y los plugins conservan el contexto y pueden pintar desde fuera', () => {
  const { bola, ctx, pintar, registros, trazos } = escena()
  bola(1, 10, '#abc')
  bola(300, 20, '#def').dibujo = () => trazos.push([ctx.fillStyle, ctx.globalAlpha])
  bola(400, 30, '#aaa').sprite = true
  registros.dibujantes.push(['sprite', () => trazos.push(['sprite'])])
  const caja = bola(20, 40, '#abc')
  caja.caja = { ancho: 10, alto: 12 }
  pintar()
  assert.deepEqual(trazos, [['#abc', 1], ['inicial', 0.5], ['sprite'], ['#abc', 15]])
  assert.equal(ctx.globalAlpha, 0.5)
})
