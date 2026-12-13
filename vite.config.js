import { defineConfig } from 'vite'
import { readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const raiz = import.meta.dirname

// Páginas del build: la portada, el juego y cada herramienta
const herramientas = readdirSync(resolve(raiz, 'herramientas')).filter((h) => existsSync(resolve(raiz, 'herramientas', h, 'index.html')))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@motor$/, replacement: resolve(raiz, 'motor/index.js') },
      { find: /^@motor\/plugins$/, replacement: resolve(raiz, 'motor/plugins/index.js') },
    ],
  },
  build: {
    rollupOptions: {
      input: {
        inicio: resolve(raiz, 'index.html'),
        juego: resolve(raiz, 'juego/index.html'),
        ...Object.fromEntries(herramientas.map((h) => [h, resolve(raiz, 'herramientas', h, 'index.html')])),
      },
    },
  },
})
