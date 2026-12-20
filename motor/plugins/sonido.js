/**
 * motor/plugins/sonido.js  —  plugin «sonido»
 *
 *   sonido({ archivos: { musica: url }, efectos: { propio: { … } }, teclaSilencio: 'KeyM' })
 *
 *   m.sonar('disparo')              efecto sintetizado (sin archivos) o archivo cargado
 *   m.sonar('musica', { bucle: true, volumen: 0.5 })  → detener(); en una escena, para al salir
 *   m.silencio, m.volumen          señales (0..1); M alterna el silencio
 *
 * Efectos incluidos: disparo, laser, explosion, golpe, moneda, salto, mejora, seleccion.
 * Un efecto propio: { onda: 'square' | 'sine' | 'triangle' | 'sawtooth' | 'ruido',
 *                     frecuencia: [desde, hasta], duracion, volumen }
 *
 * Al cambiar de escena se cortan los efectos que sigan sonando (la música en bucle de una
 * escena ya para sola al salir de ella), y una escena que no está activa no suena.
 * El navegador no deja sonar nada hasta la primera tecla o clic: el plugin se desbloquea solo.
 * Sin Web Audio (p. ej. en tests), m.sonar no hace nada.
 *
 *   m.audio: { contexto, salida, musica } para efectos y música (null sin Web Audio).
 *   m.volumenEfectos y m.volumenMusica (0..1) se aplican antes del volumen general.
 *   Un archivo en bucle suena por el canal de música; { musica: false } lo manda a efectos
 *   (p. ej. un ambiente), y { musica: true } manda ahí uno que no va en bucle.
 */

import { signal, effect, untrack, onCleanup } from '../senales.js'

export const EFECTOS = {
  disparo: { onda: 'square', frecuencia: [880, 220], duracion: 0.08, volumen: 0.15 },
  laser: { onda: 'sawtooth', frecuencia: [1400, 300], duracion: 0.12, volumen: 0.12 },
  explosion: { onda: 'ruido', frecuencia: [1200, 80], duracion: 0.45, volumen: 0.5 },
  golpe: { onda: 'ruido', frecuencia: [600, 100], duracion: 0.15, volumen: 0.35 },
  moneda: { onda: 'square', frecuencia: [988, 1319], duracion: 0.12, volumen: 0.12 },
  salto: { onda: 'square', frecuencia: [300, 700], duracion: 0.14, volumen: 0.12 },
  mejora: { onda: 'triangle', frecuencia: [440, 1760], duracion: 0.35, volumen: 0.25 },
  seleccion: { onda: 'triangle', frecuencia: [660, 990], duracion: 0.07, volumen: 0.15 },
}

export const sonido = ({ archivos = {}, efectos = {}, teclaSilencio = 'KeyM' } = {}) => ({
  nombre: 'sonido',
  instalar({ motor, contexto }) {
    const silencio = signal(false)
    const volumen = signal(0.6)
    const volumenEfectos = signal(1)
    const volumenMusica = signal(1)
    const catalogo = { ...EFECTOS, ...efectos }
    const Contexto = globalThis.AudioContext ?? globalThis.webkitAudioContext
    const api = { silencio, volumen, volumenEfectos, volumenMusica, audio: null, sonar: () => () => {}, silenciar: () => silencio.update((s) => !s) }
    if (teclaSilencio && motor.alPulsar) motor.alPulsar(teclaSilencio, api.silenciar)

    // En una escena, m.sonar solo suena mientras la escena está activa
    contexto((_, siActiva) => ({
      sonar: (nombre, opciones) => {
        let detener = () => {}
        siActiva(() => (detener = api.sonar(nombre, opciones)))()
        return detener
      },
    }))
    if (!Contexto) return api

    const audio = new Contexto()
    const maestro = audio.createGain()
    maestro.connect(audio.destination)
    const canal = (nivel) => {
      const nodo = audio.createGain()
      nodo.connect(maestro)
      effect(() => nodo.gain.setTargetAtTime(nivel(), audio.currentTime, 0.012))
      return nodo
    }
    const salida = canal(volumenEfectos)
    api.audio = { contexto: audio, salida, musica: canal(volumenMusica) }
    effect(() => maestro.gain.setTargetAtTime(silencio() ? 0 : volumen(), audio.currentTime, 0.02))

    // Desbloqueo con el primer gesto del usuario
    const desbloquear = () => audio.state === 'suspended' && audio.resume()
    for (const tipo of ['pointerdown', 'keydown']) window.addEventListener(tipo, desbloquear)
    onCleanup(() => {
      for (const tipo of ['pointerdown', 'keydown']) window.removeEventListener(tipo, desbloquear)
      audio.close()
    })

    // Archivos: se cargan en segundo plano; si aún no están, no suenan
    const buffers = new Map()
    for (const [nombre, url] of Object.entries(archivos)) {
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((datos) => audio.decodeAudioData(datos))
        .then((buffer) => buffers.set(nombre, buffer))
        .catch((error) => console.error(`[sonido] No se pudo cargar «${nombre}» (${url})`, error))
    }

    // Efectos sonando ahora mismo (no la música en bucle): se cortan al cambiar de escena
    const sonando = new Set()
    const seguir = (fuente) => {
      sonando.add(fuente)
      fuente.onended = () => sonando.delete(fuente)
    }
    const cortarTodo = () => {
      for (const fuente of sonando) fuente.stop()
      sonando.clear()
    }
    if (motor.pila) {
      let base = untrack(() => motor.pila()[0])
      effect(() => {
        const actual = motor.pila()[0] // solo la escena de abajo: abrir un cartel no corta nada
        if (actual !== base) untrack(cortarTodo)
        base = actual
      })
    }

    let ruido = null
    const bufferDeRuido = () => {
      if (ruido) return ruido
      ruido = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
      const datos = ruido.getChannelData(0)
      for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1
      return ruido
    }

    const sintetizar = ({ onda, frecuencia: [desde, hasta], duracion, volumen: v = 0.3 }) => {
      const t = audio.currentTime
      const envolvente = audio.createGain()
      envolvente.gain.setValueAtTime(v, t)
      envolvente.gain.exponentialRampToValueAtTime(0.001, t + duracion)
      envolvente.connect(salida)

      let fuente
      if (onda === 'ruido') {
        // Ruido filtrado: el filtro barre la frecuencia (explosiones, golpes)
        fuente = audio.createBufferSource()
        fuente.buffer = bufferDeRuido()
        const filtro = audio.createBiquadFilter()
        filtro.frequency.setValueAtTime(desde, t)
        filtro.frequency.exponentialRampToValueAtTime(hasta, t + duracion)
        fuente.connect(filtro).connect(envolvente)
      } else {
        fuente = audio.createOscillator()
        fuente.type = onda
        fuente.frequency.setValueAtTime(desde, t)
        fuente.frequency.exponentialRampToValueAtTime(hasta, t + duracion)
        fuente.connect(envolvente)
      }
      fuente.start(t)
      fuente.stop(t + duracion)
      seguir(fuente)
      return () => fuente.stop()
    }

    const reproducir = (buffer, { bucle = false, volumen: v = 1, musica = bucle }) => {
      const fuente = audio.createBufferSource()
      const ganancia = audio.createGain()
      fuente.buffer = buffer
      fuente.loop = bucle
      ganancia.gain.value = v
      fuente.connect(ganancia).connect(musica ? api.audio.musica : salida)
      fuente.start()
      if (!bucle) seguir(fuente)
      let detenido = false
      const detener = () => {
        if (detenido) return
        detenido = true
        fuente.stop()
      }
      if (bucle) onCleanup(detener) // la música de una escena para al salir de ella
      return detener
    }

    api.sonar = (nombre, opciones = {}) => {
      if (audio.state !== 'running') return () => {}
      if (buffers.has(nombre)) return reproducir(buffers.get(nombre), opciones)
      const efecto = typeof nombre === 'object' ? nombre : catalogo[nombre]
      if (!efecto) {
        if (!(nombre in archivos)) console.warn(`[sonido] Sonido desconocido: ${nombre}`)
        return () => {}
      }
      return sintetizar({ ...efecto, ...opciones })
    }
    return api
  },
})
