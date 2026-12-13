/** Sprite de muestra para las herramientas: un caballero de 16×16 que da un espadazo */
export function caballero() {
  const base = [
    '................',
    '.....4444.......',
    '....411114......',
    '....412214......',
    '....411114......',
    '.....4444.......',
    '....411114......',
    '...41111114.....',
    '...41111114.....',
    '...41111114.....',
    '....411114......',
    '....411114......',
    '....41..14......',
    '....41..14......',
    '....44..44......',
    '................',
  ]
  const con = (puntos) => base.map((fila, y) => [...fila].map((ch, x) => (puntos.some(([px, py]) => px === x && py === y) ? '3' : ch)).join(''))
  const alzada = Array.from({ length: 6 }, (_, i) => [11, 1 + i])
  const tajo = Array.from({ length: 5 }, (_, i) => [11 + i, 8])
  return { ancho: 16, alto: 16, fps: 6, paleta: { 1: '#94a3b8', 2: '#f5d0a9', 3: '#e2e8f0', 4: '#334155' }, fotogramas: [base, con(alzada), con(tajo)] }
}
