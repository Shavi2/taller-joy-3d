"""Junta las capturas en una sola imagen y la escribe en base64, para verla desde el registro de GitHub.

Uso: python3 android/hoja.py carpeta
"""
import base64
import io
import pathlib
import sys

from PIL import Image

fotos = [Image.open(f).convert("RGB") for f in sorted(pathlib.Path(sys.argv[1]).glob("*.png"))]
if not fotos:
    raise SystemExit(0)
fotos = [f.resize((round(f.width * 820 / max(f.size)), round(f.height * 820 / max(f.size))), Image.LANCZOS) for f in fotos]
hoja = Image.new("RGB", (sum(f.width + 10 for f in fotos), max(f.height for f in fotos)), "white")
x = 0
for f in fotos:
    hoja.paste(f, (x, 0))
    x += f.width + 10
salida = io.BytesIO()
hoja.save(salida, "JPEG", quality=72)
texto = base64.b64encode(salida.getvalue()).decode()
print("HOJA-INICIO", hoja.size)
for i in range(0, len(texto), 4000):
    print(texto[i:i + 4000])
print("HOJA-FIN")
