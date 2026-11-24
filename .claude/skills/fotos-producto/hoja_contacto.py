"""Hoja de contacto: las fotos como tarjetas sobre el fondo de la tienda (#f4f6f9), para revisarlas juntas.

Uso: python -I hoja_contacto.py SALIDA.jpg FOTO1.webp FOTO2.webp ...
"""
import sys
from PIL import Image, ImageDraw
out, paths = sys.argv[1], sys.argv[2:]
T, G = 400, 20
cols = min(3, len(paths)); rows = -(-len(paths) // cols)
hoja = Image.new("RGB", (G + cols * (T + G), G + rows * (T + G)), (244, 246, 249))
redondeo = Image.new("L", (T, T), 0)
ImageDraw.Draw(redondeo).rounded_rectangle((0, 0, T - 1, T - 1), radius=18, fill=255)
for i, p in enumerate(paths):
    im = Image.open(p).convert("RGB").resize((T, T), Image.LANCZOS)
    x, y = G + (i % cols) * (T + G), G + (i // cols) * (T + G)
    hoja.paste(im, (x, y), redondeo)
hoja.save(out, quality=90)
print("ok", out)
