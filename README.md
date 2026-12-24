# Taller JOY 3D

App web para la impresora 3D **X-MAKER JOY** de AOSEED. Sirve para buscar modelos, crear piezas propias y montar bloques encajables, y comprueba que todo cabe en los 120 × 120 × 120 mm de la impresora antes de imprimir.

No necesita instalación ni librerías: son archivos sueltos de HTML, CSS y JavaScript.

## Abrirla

- **En el ordenador:** descarga el repositorio y abre `index.html` con Chrome, Edge, Firefox o Safari. Va más fluida con un servidor local: `python3 -m http.server 8000` y luego `http://localhost:8000`.
- **Como página web:** en GitHub, *Settings → Pages → Deploy from a branch → main / (root)*. En una cuenta gratuita, el repositorio tiene que ser público.

## Qué hace

- **Buscar:** 75 modelos propios con medidas y textos ajustables, y enlaces de búsqueda a nueve webs de modelos.
- **Crear:** formas, textos, dibujos, fotos y 28 bloques encajables que se apilan solos. Une piezas, hace agujeros y abre archivos STL, OBJ, 3MF y ZIP.
- **Imprimir:** mide la pieza, la reduce o la parte en trozos, busca la mejor postura, calcula tiempo y material y descarga el STL. Los montajes de bloques salen sueltos, en una cama por color.

### Bloques

Usan 8 mm por botón y 3,2 mm por placa. Hay rectos, esquinas, rampas, tejados, rampas al revés, cilindros, conos, cúpulas, arcos, puertas, ventanas, vallas, alas, flores, bloques con agujeros, ruedas y ejes.

El encaje depende de cada impresora. Imprime primero el modelo «Prueba de encaje», mira qué número ajusta mejor y ponlo en «Holgura de los bloques». El 10 equivale a 0,10 mm. Todavía no se ha probado en una JOY real.

Las piezas de un botón son pequeñas: no son para menores de 3 años.

## Qué cambia fuera de Claude

La app nació como artifact de Claude. Abierta desde aquí funciona igual, salvo esto:

- No están «Crear con Claude», la búsqueda en internet con Claude ni el dictado.
- «Mis modelos» se guarda en el navegador, no en la nube.

## Archivos

| Archivo | Qué contiene |
| --- | --- |
| `index.html`, `app.css` | La página y su aspecto |
| `kernel.js` | Geometría: formas, bloques, uniones y restas, reparto en la cama, lectura y escritura de archivos |
| `worker.js` | Ejecuta la geometría en segundo plano |
| `view.js` | Vista 3D con WebGL 2 |
| `scene.js` | Piezas, colores, letras y grupos |
| `library.js` | Los modelos listos |
| `app.js` | Pestañas, deshacer, arrastrar y apilar |
| `crear.js`, `buscar.js`, `imprimir.js` | Cada una de las tres pestañas |
| `nube.js` | Claude, descargas y «Mis modelos» |
| `formas.webp`, `modelos.webp` | Miniaturas |

## Pruebas

Con Node instalado:

```sh
for f in pruebas/*.js; do node "$f"; done
```

- `tipos-de-bloque.js`: que cada bloque esté cerrado, mida lo que debe, no choque con los botones de abajo y agarre.
- `montajes.js`: que en cada montaje nada choque y todo quede unido.
- `geometria.js`, `escenas.js`, `bloques.js`, `archivos.js`: uniones, restas, bloques y formatos de archivo.

Si cambias la paleta de `crear.js` o los modelos de `library.js`, vuelve a dibujar las miniaturas con `python3 pruebas/miniaturas.py`. Su orden tiene que coincidir con el de las listas.

## Avisos

Proyecto personal, sin relación con AOSEED. LEGO es una marca del Grupo LEGO, que no patrocina ni avala este proyecto.
