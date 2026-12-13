/**
 * Recorre un árbol de diálogo del editor de diálogos con el plugin «dialogos».
 *   conversar(m, DIALOGO, { desde, estado, alTerminar: (estado) => … })
 * Cada nodo: { quien, lineas, opciones: [{ texto, ir, si, fija }], ir, fija }
 * `fija: 'marca'` guarda estado.marca = true; `si: 'marca'` o `si: '!marca'` muestra
 * la opción solo si se cumple. Un `ir` vacío o a un nodo que no existe termina.
 */
export function conversar(m, dialogo, { desde = dialogo.inicio, estado = {}, alTerminar } = {}) {
  const cumple = (si) => !si || (si.startsWith('!') ? !estado[si.slice(1)] : !!estado[si])
  const fijar = (marca) => marca && (estado[marca] = true)

  const ir = (id) => {
    const nodo = dialogo.nodos[id]
    if (!nodo) return alTerminar?.(estado)
    fijar(nodo.fija)
    const opciones = (nodo.opciones ?? []).filter((o) => cumple(o.si))
    m.decir(nodo.lineas.length ? nodo.lineas : ['…'], {
      quien: nodo.quien || undefined,
      opciones: opciones.map((o) => ({ texto: o.texto, origen: o })),
      alTerminar: (elegida) => {
        if (!elegida) return ir(nodo.ir)
        fijar(elegida.origen.fija)
        ir(elegida.origen.ir)
      },
    })
  }
  ir(desde)
  return estado
}
