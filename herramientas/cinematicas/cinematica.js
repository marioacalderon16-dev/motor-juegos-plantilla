/**
 * Reproduce una cinemática del editor de cinemáticas dentro de una escena.
 *   reproducirCinematica(m, CINEMATICA, { alTerminar, desde, reproducir, alPaso })
 * Usa m.decir (plugin dialogos), m.sacudir / m.destello (efectos) y m.sonar (sonido) si están.
 * Pasos: esperar, decir, andar, mover, aparecer, desaparecer, mirar, franjas, fundido,
 * cartel, sacudir, destello, sonar. Con `junto: true` el paso no espera: arranca a la
 * vez que el siguiente. `desde` aplica al instante los pasos anteriores; `reproducir: false`
 * se queda quieta en ese punto (útil para previsualizar).
 */
const suave = (k) => k * k * (3 - 2 * k)

export function reproducirCinematica(m, cine, { desde = 0, reproducir = true, alTerminar, alPaso } = {}) {
  const actores = Object.fromEntries(Object.entries(cine.actores).map(([id, a]) => [id, { mira: 1, tam: 1, ...a, andando: false }]))
  const vista = { franjas: 0, fundido: 0, cartel: null, opacidadCartel: 0 }
  const tareas = new Set()
  let t = 0
  let paso = 0
  let activa = true

  m.cadaFotograma((dt) => {
    t += dt
    if (activa) for (const tarea of [...tareas]) tarea(dt)
  })

  const durante = (s, cadaVez, sigue) => {
    if (s <= 0) return cadaVez(1), sigue()
    let pasado = 0
    const tarea = (dt) => {
      pasado = Math.min(s, pasado + dt)
      cadaVez(pasado / s)
      if (pasado >= s) tareas.delete(tarea), sigue()
    }
    tareas.add(tarea)
  }
  const cambiar = (obj, destino, s, sigue) => {
    const inicio = Object.fromEntries(Object.keys(destino).map((k) => [k, obj[k]]))
    durante(s, (k) => Object.keys(destino).forEach((c) => (obj[c] = inicio[c] + (destino[c] - inicio[c]) * suave(k))), sigue)
  }

  const ejecutar = (p, sigue, alInstante = false) => {
    const a = actores[p.actor]
    const s = alInstante ? 0 : (p.s ?? 0)
    switch (p.tipo) {
      case 'esperar':
        return durante(s, () => {}, sigue)
      case 'decir':
        if (alInstante || !m.decir) return sigue()
        return m.decir(p.lineas?.length ? p.lineas : ['…'], { quien: actores[p.quien]?.nombre ?? undefined, alTerminar: () => sigue() })
      case 'andar':
        if (!a) return sigue()
        a.mira = Math.sign(p.x - a.x) || a.mira
        a.andando = !alInstante
        return cambiar(a, { x: p.x }, s, () => ((a.andando = false), sigue()))
      case 'mover':
        return a ? cambiar(a, { x: p.x, y: p.y }, s, sigue) : sigue()
      case 'aparecer':
      case 'desaparecer':
        if (a) a.visible = p.tipo === 'aparecer'
        return sigue()
      case 'mirar':
        if (a) a.mira = p.lado
        return sigue()
      case 'franjas':
      case 'fundido':
        return cambiar(vista, { [p.tipo]: p.valor }, s, sigue)
      case 'cartel':
        if (alInstante) return sigue()
        vista.cartel = p.texto
        return durante(s, (k) => (vista.opacidadCartel = Math.min(1, Math.sin(k * Math.PI) * 2)), () => ((vista.cartel = null), sigue()))
      case 'sacudir':
        if (!alInstante) m.sacudir?.(p.fuerza, p.s)
        return sigue()
      case 'destello':
        if (!alInstante) m.destello?.(p.color, p.s)
        return sigue()
      case 'sonar':
        if (!alInstante) m.sonar?.(p.efecto)
        return sigue()
      default:
        return sigue()
    }
  }

  const siguiente = () => {
    if (!activa) return
    if (paso >= cine.pasos.length) return alPaso?.(-1), alTerminar?.()
    const i = paso++
    alPaso?.(i)
    const p = cine.pasos[i]
    if (p.junto) ejecutar(p, () => {}), siguiente()
    else ejecutar(p, siguiente)
  }

  for (; paso < Math.min(desde, cine.pasos.length); paso++) ejecutar(cine.pasos[paso], () => {}, true)
  if (reproducir) siguiente()

  // ─── Dibujo ───
  m.dibujar(() => {
    const l = m.lienzo
    const { ancho, alto, ctx } = l
    const { cielo = ['#0b1120', '#334155'], suelo = '#1f2937', horizonte = 0.72 } = cine.fondo ?? {}
    const gradiente = ctx.createLinearGradient(0, 0, 0, alto * horizonte)
    gradiente.addColorStop(0, cielo[0])
    gradiente.addColorStop(1, cielo[1])
    ctx.fillStyle = gradiente
    ctx.fillRect(0, 0, ancho, alto)
    l.rect(0, alto * horizonte, ancho, alto, suelo)

    for (const a of Object.values(actores).filter((a) => a.visible).sort((p, q) => p.y - q.y)) dibujarActor(l, a, t)

    if (vista.cartel) l.titulo(vista.cartel, alto / 2, { tamano: 28, color: '#f8fafc', opacidad: vista.opacidadCartel })
    const franja = alto * 0.12 * vista.franjas
    if (franja > 0) l.rect(0, 0, ancho, franja, '#000'), l.rect(0, alto - franja, ancho, franja, '#000')
    if (vista.fundido > 0) l.rect(0, 0, ancho, alto, '#000', { opacidad: vista.fundido })
  })

  return {
    actores,
    vista,
    detener: () => ((activa = false), tareas.clear()),
  }
}

// Figura sencilla: (x, y) son los pies
function dibujarActor(l, a, t) {
  const e = a.tam
  const paso = a.andando ? Math.sin(t * 12) : 0
  const bote = a.andando ? Math.abs(Math.sin(t * 12)) * 2 * e : 0
  const y = a.y - bote
  l.rect(a.x - 6 * e + paso * 2 * e, y - 14 * e, 4 * e, 14 * e, '#1f2937')
  l.rect(a.x + 2 * e - paso * 2 * e, y - 14 * e, 4 * e, 14 * e, '#1f2937')
  l.rect(a.x - 8 * e, y - 38 * e, 16 * e, 26 * e, a.color ?? '#64748b')
  l.circulo(a.x, y - 46 * e, 8 * e, a.piel ?? '#f5d0a9')
  l.rect(a.x - 8 * e, y - 56 * e, 16 * e, 6 * e, a.pelo ?? '#451a03')
  l.rect(a.x + (a.mira > 0 ? 3 : -5) * e, y - 48 * e, 2 * e, 2 * e, '#0f172a')
}
