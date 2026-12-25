# Taller JOY 3D

App para la impresora 3D **X-MAKER JOY** de AOSEED. Sirve para buscar modelos, crear piezas propias y montar bloques encajables, y comprueba que todo cabe en los 120 × 120 × 120 mm de la impresora antes de imprimir.

![Taller JOY en el móvil: buscar, un coche de bloques, imprimir por colores y un castillo en modo oscuro](docs/app.webp)

## En el móvil o la tablet (Android)

1. Descarga **[Taller-JOY.apk](https://github.com/Shavi2/taller-joy-3d/releases/latest/download/Taller-JOY.apk)**.
2. Ábrelo. Android pedirá permiso para instalar apps desde el navegador: acéptalo solo para esta instalación. También puede avisar de que no conoce la app, porque no está en Play Store.
3. Para actualizar, descarga la versión nueva e instálala encima: tus modelos se conservan.

Necesita Android 8 o posterior. Funciona sin internet y no pide ningún permiso; los enlaces a las webs de modelos se abren en tu navegador.

- Los STL se guardan en **Descargas**, carpeta **Taller JOY**, y se pueden compartir desde la propia app. En Android 8 y 9, el móvil pregunta dónde guardarlos.
- Si te bajas un modelo de internet, ábrelo con «Abrir archivo» o tócalo en Descargas y elige Taller JOY.

## En el ordenador

Descarga el repositorio (**Code → Download ZIP**), descomprímelo y abre `index.html` con Chrome, Edge, Firefox o Safari. No hay que instalar nada.

## Qué hace

- **Buscar:** 75 modelos propios con medidas y textos ajustables, y enlaces de búsqueda a nueve webs de modelos.
- **Crear:** formas, textos, dibujos, fotos y 28 bloques encajables que se apilan solos. Une piezas, hace agujeros y abre archivos STL, OBJ, 3MF y ZIP.
- **Imprimir:** mide la pieza, la reduce o la parte en trozos, busca la mejor postura, calcula tiempo y material y guarda el STL. Los montajes de bloques salen sueltos, en una cama por color.

### Bloques

Usan 8 mm por botón y 3,2 mm por placa. Hay rectos, esquinas, rampas, tejados, rampas al revés, cilindros, conos, cúpulas, arcos, puertas, ventanas, vallas, alas, flores, bloques con agujeros, ruedas y ejes.

El encaje depende de cada impresora. Imprime primero el modelo «Prueba de encaje», mira qué número ajusta mejor y ponlo en «Holgura de los bloques». El 10 equivale a 0,10 mm. Todavía no se ha probado en una JOY real.

Las piezas de un botón son pequeñas: no son para menores de 3 años.

## Dónde se guardan tus modelos

«Mis modelos» se guarda solo en ese móvil o en ese navegador. Si desinstalas la app o borras los datos del navegador, se pierden: descarga el STL de los que quieras conservar.

La app nació como artifact de Claude. Fuera de Claude no están «Crear con Claude», la búsqueda en internet con Claude ni el dictado.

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
| `android/` | La app de Android, que enseña esta misma página |

## El APK

Cada cambio de la app en `main` compila el APK en GitHub y lo publica en [Releases](https://github.com/Shavi2/taller-joy-3d/releases). No hay que hacer nada a mano.

- `android/web.py` copia la página dentro de la app, con las letras incluidas para que funcione sin internet.
- `android/clave.sh` trae la clave de firma, que no está en el repositorio: es un archivo de la versión en borrador «Clave de firma», que solo ve quien puede escribir en él. **No la publiques ni la borres**: sin ella, las versiones nuevas no se podrían instalar encima de las anteriores.
- `android/probar.py` instala el APK en un Android emulado y lo usa como una persona. Se lanza desde *Actions → APK de Android → Run workflow*, que no publica ninguna versión, o con `[probar]` en el mensaje del commit. El emulador se cierra solo a veces, así que cada prueba se repite en tres máquinas; basta con que salga bien en una.

## Pruebas de la geometría

Con Node instalado:

```sh
for f in pruebas/*.js; do node "$f"; done
```

- `tipos-de-bloque.js`: que cada bloque esté cerrado, mida lo que debe, no choque con los botones de abajo y agarre.
- `montajes.js`: que en cada montaje nada choque y todo quede unido.
- `geometria.js`, `escenas.js`, `bloques.js`, `archivos.js`: uniones, restas, bloques y formatos de archivo.

Si cambias la paleta de `crear.js` o los modelos de `library.js`, vuelve a dibujar las miniaturas con `python3 pruebas/miniaturas.py`. Su orden tiene que coincidir con el de las listas. Los puntos suspensivos de `app.css` los dibuja `pruebas/puntos.py`.

## Avisos

Proyecto personal, sin relación con AOSEED. LEGO es una marca del Grupo LEGO, que no patrocina ni avala este proyecto.

Letras incluidas en el APK: M PLUS Rounded 1c, Alfa Slab One, Bangers, Black Ops One, Pacifico, Press Start 2P y Titan One, todas con licencia SIL Open Font 1.1.
