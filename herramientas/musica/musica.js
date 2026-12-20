/**
 * Toca una canción del compositor de música con Web Audio (la del plugin «sonido»).
 *   const parar = tocarMusica(m.audio, CANCION)        // en bucle; parar() la corta
 *   m.audio es { contexto, salida, musica }: suena por el canal de música (m.volumenMusica),
 *   y así respeta también el volumen general y el silencio (M). Sin `musica`, usa `salida`.
 *
 * CANCION = { bpm, pasos, pistas: [{ nombre, instrumento, volumen, notas: [{ paso, nota, largo }] }] }
 *   Cada paso es una semicorchea. `nota` es MIDI (60 = do central); en la batería 0 bombo, 1 caja, 2 charles.
 *   instrumento: square | triangle | sawtooth | sine | bateria
 */
const frecuencia = (n) => 440 * 2 ** ((n - 69) / 12)
let ruido = null

export function tocarNota(audio, instrumento, nota, cuando, duracion, volumen = 0.3) {
  const { contexto: ctx, salida } = audio
  const env = ctx.createGain()
  env.connect(salida)
  if (instrumento === 'bateria') {
    if (nota === 0) {
      const osc = ctx.createOscillator()
      osc.frequency.setValueAtTime(150, cuando)
      osc.frequency.exponentialRampToValueAtTime(40, cuando + 0.15)
      env.gain.setValueAtTime(volumen * 1.6, cuando)
      env.gain.exponentialRampToValueAtTime(0.001, cuando + 0.2)
      osc.connect(env)
      osc.start(cuando)
      osc.stop(cuando + 0.22)
      return
    }
    if (!ruido) {
      ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const datos = ruido.getChannelData(0)
      for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1
    }
    const fuente = ctx.createBufferSource()
    fuente.buffer = ruido
    const filtro = ctx.createBiquadFilter()
    filtro.type = 'highpass'
    filtro.frequency.value = nota === 1 ? 1200 : 7000
    const largo = nota === 1 ? 0.15 : 0.05
    env.gain.setValueAtTime(volumen * (nota === 1 ? 1 : 0.6), cuando)
    env.gain.exponentialRampToValueAtTime(0.001, cuando + largo)
    fuente.connect(filtro).connect(env)
    fuente.start(cuando)
    fuente.stop(cuando + largo + 0.02)
    return
  }
  const osc = ctx.createOscillator()
  osc.type = instrumento
  osc.frequency.value = frecuencia(nota)
  env.gain.setValueAtTime(0, cuando)
  env.gain.linearRampToValueAtTime(volumen, cuando + 0.01)
  env.gain.setTargetAtTime(volumen * 0.6, cuando + 0.01, 0.08)
  env.gain.setTargetAtTime(0, cuando + duracion, 0.03)
  osc.connect(env)
  osc.start(cuando)
  osc.stop(cuando + duracion + 0.2)
}

export function tocarMusica(audio, cancion, { bucle = true, alPaso } = {}) {
  if (!audio) return () => {}
  const ctx = audio.contexto
  if (audio.musica) audio = { contexto: ctx, salida: audio.musica }
  const dur = 60 / cancion.bpm / 4
  let paso = 0
  let siguiente = ctx.currentTime + 0.05
  const reloj = setInterval(() => {
    while (siguiente < ctx.currentTime + 0.12) {
      for (const p of cancion.pistas) {
        if (p.mudo) continue
        for (const n of p.notas) if (n.paso === paso) tocarNota(audio, p.instrumento, n.nota, siguiente, (n.largo ?? 1) * dur * 0.95, p.volumen)
      }
      if (alPaso) {
        const [p, espera] = [paso, (siguiente - ctx.currentTime) * 1000]
        setTimeout(() => alPaso(p), Math.max(0, espera))
      }
      siguiente += dur
      paso++
      if (paso >= cancion.pasos) {
        if (!bucle) return clearInterval(reloj)
        paso = 0
      }
    }
  }, 25)
  return () => clearInterval(reloj)
}
