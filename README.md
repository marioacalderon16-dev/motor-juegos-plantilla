# Plantilla de juego

Proyecto completo y autónomo para empezar cualquier juego: trae el motor, todas las herramientas y un juego jugable (recoger monedas sin que te pillen los guardias).

## Qué es

Un motor propio para **juegos 2D en el navegador**, escrito en JavaScript sin librerías (solo Vite para desarrollar). Dibuja en un `canvas` y todo está en español: código, comentarios y mensajes de error.

Sirve para juegos como estos:

- **Vista desde arriba** (aventura, laberintos, sigilo, mazmorras): el héroe se mueve en cuatro direcciones por un mapa de casillas.
- **Plataformas**: saltar, caer y pararse sobre plataformas.
- **Con algo de narración**: diálogos, cinemáticas, música y sonidos.

El motor trae lo común a casi cualquier juego: el bucle de tiempo, el teclado, las escenas (título, juego, fin), choques, cámara, mapas hechos con letras (`#` muro, `@` héroe…), luces, partículas, pausa al cambiar de pestaña y un inspector para ver qué pasa por dentro.

Las **herramientas** son páginas para crear sin programar (mapas, mazmorras, enemigos, sprites, sonidos, música, cámara, luces, diálogos…). Cada una tiene un botón **Copiar código** que da lo que se pega en el juego.

No es para 3D ni para juegos en red con varios jugadores.

## Qué necesitas

- [Node.js](https://nodejs.org) 20.19 o más nuevo (`node --version`). Con él vienen `npm` y `npx`.
- Un navegador moderno.

## Empezar un juego nuevo

**Con degit** (desde cualquier carpeta, sin historial de git):

```bash
npx degit marioacalderon16-dev/motor-juegos-plantilla mi-juego
cd mi-juego
npm install
npm run dev
```

**Desde una copia local de la plantilla:** abre una terminal **en esta carpeta** (`plantilla/`) y escribe:

```bash
npm run nuevo-juego -- mi-juego "Mi juego"
```

Crea la carpeta `../mi-juego` (al lado de `plantilla/`) con una copia de la plantilla y pone el nombre y el título en `package.json`, la portada, `juego/index.html`, `juego/config.js` y este README. Después:

```bash
cd ../mi-juego
npm install
npm run dev
```

Abre la dirección que muestra Vite (normalmente `http://localhost:5173/`): la portada tiene el botón **Jugar** y la lista de herramientas.

## Estructura

```
mi-juego/
├── index.html          portada: jugar y herramientas
├── package.json        npm run dev | build | preview
├── vite.config.js      alias @motor y páginas del build
├── motor/              el motor (no hace falta tocarlo)
├── herramientas/       editores y generadores; cada uno con su «Copiar código»
└── juego/              TU JUEGO: aquí se trabaja
    ├── index.html        la página del juego
    ├── main.js           arranca el motor: plugins y escenas
    ├── config.js         título y tamaño de pantalla
    ├── datos/            lo que pegas desde las herramientas
    │   ├── mapa.js         Editor de mapas o Generador de mazmorras
    │   ├── camara.js       Editor de cámara
    │   ├── enemigos.js     Diseñador de enemigos
    │   └── heroe.js        a mano
    ├── escenas/          titulo.js, juego.js (mapa y reglas), fin.js
    ├── entidades/        heroe.js, enemigo.js, moneda.js
    └── interfaz/hud.js   vidas y monedas en pantalla
```

Regla general: los **datos** dicen *qué* hay, las **entidades** *cómo es* cada cosa y las **escenas** *qué pasa*.

## Flujo de trabajo

1. Abre una herramienta desde la portada, crea lo que quieras y pulsa **Copiar código**.
2. Pega solo la parte `export const …` en el archivo de `juego/datos/` que corresponda (cada archivo dice de qué herramienta viene).
3. Guarda: la página del juego se recarga sola.

## Cambiar cosas

| Quiero… | Dónde |
|---|---|
| Otro mapa | `juego/datos/mapa.js`: MAPA y COLORES del editor de mapas; del generador de mazmorras, el contenido de MAZMORRA como MAPA. Caracteres: `#` muro, `.` suelo, `@` héroe, `E` enemigo, `C` moneda. |
| Otra cámara | `juego/datos/camara.js` |
| Otros enemigos | `juego/datos/enemigos.js` (solo el objeto ENEMIGOS). El tipo de `E` se elige en la leyenda de `juego/escenas/juego.js`. |
| Un carácter nuevo en el mapa (p. ej. `K` llave) | Crea `juego/entidades/llave.js` y añade `K: (pos) => crearLlave(m, pos)` a la leyenda de `juego/escenas/juego.js`. |
| Otra regla (ganar, perder, puntos) | `m.cadaPaso` en `juego/escenas/juego.js` |
| Otra pantalla (menú, tienda…) | Un archivo en `juego/escenas/` y añádelo a `escenas` en `juego/main.js`; se cambia con `m.ir('nombre')`. |
| Un plugin del motor (luces, diálogos…) | `plugins` en `juego/main.js` (están en `motor/plugins/`). |

## Usar otras herramientas en el juego

Sus datos van a un archivo nuevo en `juego/datos/`; su función se importa de `herramientas/`. Desde un archivo de `juego/escenas/`, `juego/entidades/` o `juego/interfaz/`:

| Herramienta | Importar |
|---|---|
| Sprites | `pintarSprite` de `../../herramientas/sprites/pintar-sprite.js` |
| Colisiones | `choqueDe`, `cajasDe` de `../../herramientas/colisiones/colisiones.js` |
| Luces | plugin `luces(AMBIENTE)` en `main.js` y una entidad con `luz` por cada luz |
| Partículas | `crearEmisor` de `../../herramientas/particulas/particulas.js` |
| Sonidos | `m.sonar(objeto)` (plugin `sonido`, ya incluido) |
| Música | `tocarMusica(m.audio, CANCION)` de `../../herramientas/musica/musica.js` |
| Diálogos | plugin `dialogos()` y `conversar` de `../../herramientas/dialogos/conversar.js` |
| Cinemáticas | `reproducirCinematica` de `../../herramientas/cinematicas/cinematica.js` |
| Controles de plataformas | `moverPlataformero` de `../../herramientas/controles/plataformero.js` |
| Interfaz | `dibujarInterfaz` de `../../herramientas/interfaz/interfaz.js` |
| Curvas | `curva`, `crearRuta`, `recorrer` de `../../herramientas/curvas/curvas.js` |

## Pruebas

```bash
npm test
```

Corre las pruebas del motor (`tests/`, con el probador que trae Node). Sirven para comprobar que un cambio en el motor no rompió nada.

## Publicar

```bash
npm run build
```

Deja la web lista en `dist/` (portada, juego y herramientas).

## Mantener la plantilla

No edites la plantilla para un juego concreto: crea una copia con `nuevo-juego` y trabaja en ella. Lo que cambies aquí (por ejemplo una mejora del motor o de una herramienta) solo lo tendrán los juegos que crees después.
