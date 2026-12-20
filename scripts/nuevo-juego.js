/**
 * npm run nuevo-juego -- nombre ["Título del juego"]
 *
 * Copia esta plantilla en ../<nombre> (al lado de la plantilla) y pone el nombre y el título en
 * package.json, la portada, juego/index.html, juego/config.js y README.md.
 * La copia es el juego: no lleva este script. Nunca sobrescribe nada.
 */

import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'

const plantilla = resolve(import.meta.dirname, '..')
const [nombre, titulo = nombre] = process.argv.slice(2)

if (!nombre || !/^[a-z][a-z0-9-]*$/.test(nombre)) {
  console.error('Uso: npm run nuevo-juego -- nombre ["Título del juego"]   (nombre en minúsculas, números y guiones: mi-juego)')
  process.exit(1)
}
const carpeta = resolve(plantilla, '..', nombre)
if (existsSync(carpeta)) {
  console.error(`Ya existe ${carpeta}`)
  process.exit(1)
}

cpSync(plantilla, carpeta, { recursive: true, filter: (ruta) => !['node_modules', 'dist'].includes(basename(ruta)) })
rmSync(resolve(carpeta, 'scripts'), { recursive: true, force: true })

const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const js = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const cambiar = (archivo, cambios) => {
  const ruta = resolve(carpeta, archivo)
  let texto = readFileSync(ruta, 'utf8')
  for (const [de, a] of cambios) texto = texto.replace(de, a)
  writeFileSync(ruta, texto)
}
const paquete = JSON.parse(readFileSync(resolve(carpeta, 'package.json'), 'utf8'))
paquete.name = nombre
delete paquete.scripts['nuevo-juego']
writeFileSync(resolve(carpeta, 'package.json'), JSON.stringify(paquete, null, 2) + '\n')
cambiar('index.html', [['<title>Plantilla</title>', `<title>${html(titulo)}</title>`], ['<h1 id="titulo">Plantilla</h1>', `<h1 id="titulo">${html(titulo)}</h1>`]])
cambiar('juego/index.html', [['<title>Plantilla</title>', `<title>${html(titulo)}</title>`]])
cambiar('juego/config.js', [["export const TITULO = 'Plantilla'", `export const TITULO = ${js(titulo)}`]])
cambiar('README.md', [['# Plantilla de juego', `# ${titulo}`]])

console.log(`Creado ${carpeta}

  cd ../${nombre}
  npm install
  npm run dev`)
