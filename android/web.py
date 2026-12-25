"""Deja en android/app/build/web la página que va dentro del APK, con las letras incluidas para que funcione sin internet.

Uso: python3 android/web.py
"""
import pathlib
import re
import shutil
import time
import urllib.error
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "android/app/build/web"
# Con esta identificación Google Fonts entrega WOFF2, que es lo que entiende el WebView de Android.
NAVEGADOR = {"User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"}
ALFABETOS = {"latin", "latin-ext"}
LICENCIAS = ["mplusrounded1c", "alfaslabone", "bangers", "blackopsone", "pacifico", "pressstart2p", "titanone"]


def bajar(url):
    """Descarga una dirección; si el servidor está saturado o no responde, espera un poco y lo vuelve a intentar."""
    for intento in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=NAVEGADOR), timeout=60) as r:
                return r.read()
        except OSError as e:  # HTTPError y URLError lo son
            if intento == 5 or getattr(e, "code", 500) in (400, 401, 403, 404, 410):
                raise
            print(f"{e}: {url}; otro intento en {2 ** intento * 3} s", flush=True)
            time.sleep(2 ** intento * 3)


GOOGLE = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
COMUN = "This Font Software is licensed under the SIL Open Font License, Version 1.1."


def licencia(letra):
    """La licencia de una letra. Si su carpeta no trae el texto, se arma con su copyright y el texto común de la OFL."""
    try:
        return bajar(f"{GOOGLE}{letra}/OFL.txt").decode("utf-8")
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
    datos = bajar(f"{GOOGLE}{letra}/METADATA.pb").decode("utf-8")
    if not re.search(r'^license: "OFL"', datos, re.M):
        raise SystemExit(f"«{letra}» no tiene licencia OFL: revisa si se puede incluir")
    comun = bajar(f"{GOOGLE}bangers/OFL.txt").decode("utf-8")
    return re.search(r'copyright: "([^"]+)"', datos).group(1) + "\n\n" + comun[comun.index(COMUN):]


if SALIDA.exists():
    shutil.rmtree(SALIDA)
(SALIDA / "fuentes").mkdir(parents=True)
for f in RAIZ.iterdir():
    if f.suffix in {".html", ".css", ".js", ".webp"}:
        shutil.copy(f, SALIDA)

html = (SALIDA / "index.html").read_text("utf-8")
enlaces = re.findall(r'<link rel="stylesheet" href="(https://fonts\.googleapis\.com/[^"]+)">\n?', html)
assert enlaces, "index.html ya no pide letras a Google Fonts: revisa este archivo"
reglas, vistos = [], {}
for url in enlaces:
    css = bajar(url.replace("&amp;", "&")).decode("utf-8")
    for alfabeto, regla in re.findall(r"/\* ([\w\[\]-]+) \*/\s*(@font-face\s*\{.*?\})", css, re.S):
        if alfabeto not in ALFABETOS:
            continue
        origen = re.search(r"url\((https://[^)]+)\)", regla).group(1)
        if origen not in vistos:
            familia = re.search(r"font-family:\s*'([^']+)'", regla).group(1)
            peso = re.search(r"font-weight:\s*(\d+)", regla).group(1)
            vistos[origen] = f"{re.sub('[^A-Za-z0-9]+', '', familia)}-{peso}-{alfabeto}.woff2"
            (SALIDA / "fuentes" / vistos[origen]).write_bytes(bajar(origen))
        reglas.append(regla.replace(origen, vistos[origen]))
familias = {re.search(r"font-family:\s*'([^']+)'", r).group(1) for r in reglas}
assert len(familias) == len(LICENCIAS), f"faltan letras: {sorted(familias)}"
(SALIDA / "fuentes/fuentes.css").write_text("\n".join(reglas) + "\n", "utf-8")
textos = [licencia(k) for k in LICENCIAS]
(SALIDA / "fuentes/LICENCIAS.txt").write_text(("\n\n" + "=" * 70 + "\n\n").join(textos), "utf-8")

for k, url in enumerate(enlaces):
    html = html.replace(f'<link rel="stylesheet" href="{url}">', "" if k else '<link rel="stylesheet" href="fuentes/fuentes.css">')
assert "https://fonts." not in html
(SALIDA / "index.html").write_text(html, "utf-8")
total = sum(f.stat().st_size for f in SALIDA.rglob("*") if f.is_file())
print(f"{len(vistos)} archivos de letra de {len(familias)} familias; la página ocupa {total / 1024:.0f} KB")
