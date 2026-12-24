"""Vuelve a dibujar formas.webp y modelos.webp. Hay que ejecutarlo al cambiar la paleta (crear.js) o la biblioteca (library.js).

Necesita: pip install playwright pillow && playwright install chromium
"""
import base64, functools, http.server, io, pathlib, threading

from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

FORMA = """i => {
  const n = App.palNode(i, { col: 'azul' }), m = S.meshNow(n), b = K.bbox(m.v), v = App.view, plana = b[5] - b[2] < 11 && n.t !== 'torus' && n.t !== 'brick';
  v.items = [{ g: v.geo(m, 32), c: [0, 0, 0], col: S.colOf(n.col).h }];
  return v.snap(368, 320, v.frame(b, 1.15, -.55, plana ? 1.02 : .44, 1.0), 'image/png');
}"""
MODELO = """async i => {
  const L = LIB[i], n = { id: 'x', t: 'gen', k: [1, 1, 1], c: [0, 0, 0], r: [0, 0, 0], o: { g: L.id, p: {} } }; await S.ensure(n);
  let m = S.meshNow(n); if (L.show) m = K.transform(m, K.rot(L.show), [0, 0, 0]);
  const b = K.bbox(m.v), v = App.view, h = b[5] - b[2], bajo = h < 14, bloque = L.cat === 'Bloques'; v.items = [{ g: v.geo(m, 32), c: [0, 0, 0] }];
  return v.snap(640, 500, v.frame(b, 1.28, -.5, bloque ? (bajo ? .72 : .42) : bajo ? .95 : .42, bloque && bajo && b[3] - b[0] < 60 ? 1.12 : 1.02), 'image/png');
}"""


class Mudo(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def hoja(imagenes, columnas, ancho, alto, salida, calidad):
    filas = (len(imagenes) + columnas - 1) // columnas
    lienzo = Image.new("RGBA", (columnas * ancho, filas * alto), (0, 0, 0, 0))
    for k, im in enumerate(imagenes):
        lienzo.paste(im.resize((ancho, alto), Image.LANCZOS), ((k % columnas) * ancho, (k // columnas) * alto))
    lienzo.save(salida, "WEBP", quality=calidad, method=6, alpha_quality=80)
    print(salida.name, lienzo.size, round(salida.stat().st_size / 1024), "KB")


servidor = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Mudo, directory=RAIZ))
threading.Thread(target=servidor.serve_forever, daemon=True).start()
with sync_playwright() as p:
    navegador = p.chromium.launch(args=ARGS)
    pagina = navegador.new_page(viewport={"width": 1200, "height": 800})
    pagina.on("pageerror", lambda e: print("ERROR:", e))
    pagina.goto(f"http://127.0.0.1:{servidor.server_port}/index.html", wait_until="domcontentloaded")
    pagina.wait_for_function("self.App && App.view && !App.view.dead")
    pagina.wait_for_timeout(1500)
    leer = lambda u: Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGBA")
    formas = [leer(pagina.evaluate(FORMA, i)) for i in range(pagina.evaluate("App.PALF.length"))]
    modelos = [leer(pagina.evaluate(MODELO, i)) for i in range(pagina.evaluate("LIB.length"))]
    navegador.close()
hoja(formas, 8, 184, 160, RAIZ / "formas.webp", 82)
hoja(modelos, 6, 320, 250, RAIZ / "modelos.webp", 80)
