"""Dibuja los puntos suspensivos de la app y los escribe en app.css como letra «Puntos».

Los de M PLUS Rounded van a media altura, a la japonesa. Estos son tres puntos redondos a ras de línea.
No se toman de la letra del sistema con local() porque, en Android, el WebView se los pide a los servicios de Google
y se queda enganchado a ellos: cuando se actualizan, el sistema cierra la app de golpe.

Uso, con pip install fonttools: python3 pruebas/puntos.py
"""
import base64
import io
import math
import pathlib
import re

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

CSS = pathlib.Path(__file__).resolve().parent.parent / "app.css"


def letra(diametro, paso=300):
    """Un archivo WOFF con un solo signo: tres círculos de ese diámetro, en milésimas del tamaño de letra."""
    pen, r = TTGlyphPen(None), diametro / 2
    for k in range(3):
        cx, cy = paso * (k + 0.5), r - 8  # lo redondo baja un poco de la línea para que parezca apoyado
        fuera = [(round(cx + r / math.cos(math.pi / 8) * math.cos(-math.pi * (i + 0.5) / 4)), round(cy + r / math.cos(math.pi / 8) * math.sin(-math.pi * (i + 0.5) / 4))) for i in range(8)]
        pen.qCurveTo(*fuera, None)
        pen.closePath()
    vacio = TTGlyphPen(None).glyph()
    f = FontBuilder(1000, isTTF=True)
    f.setupGlyphOrder([".notdef", "ellipsis"])
    f.setupCharacterMap({0x2026: "ellipsis"})
    f.setupGlyf({".notdef": vacio, "ellipsis": pen.glyph()})
    f.setupHorizontalMetrics({".notdef": (0, 0), "ellipsis": (3 * paso, round(paso / 2 - r))})
    f.setupHorizontalHeader(ascent=800, descent=-200)
    f.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
    f.setupNameTable({"familyName": "Puntos", "styleName": "Regular"})
    f.setupPost(keepGlyphNames=False)
    f.font["head"].created = f.font["head"].modified = 3_800_000_000  # siempre igual, para que el archivo no cambie sin motivo
    f.font.recalcTimestamp = False
    f.font.flavor = "woff"
    b = io.BytesIO()
    f.save(b)
    return base64.b64encode(b.getvalue()).decode()


reglas = "\n".join(
    f"@font-face{{font-family:Puntos;src:url(data:font/woff;base64,{letra(d)}) format('woff');font-weight:{peso};unicode-range:U+2026}}"
    for peso, d in (("100 600", 128), ("601 900", 172)))
css = CSS.read_text("utf-8")
css, n = re.subn(r"(?:@font-face\{font-family:Puntos;[^\n]*\}\n)+", lambda _: reglas + "\n", css)
assert n == 1, "app.css ya no tiene la letra «Puntos»"
CSS.write_text(css, "utf-8")
print(f"{len(reglas)} bytes en app.css")
