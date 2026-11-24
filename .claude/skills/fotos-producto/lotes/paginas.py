"""Hojas de revisión para el usuario: todas las fotos del manifiesto, por categoría, 40 por página."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
man, fotos, salida = sys.argv[1:4]
m = json.load(open(man, encoding="utf-8"))["productos"]
orden = ["celulares", "tablets", "computadores", "relojes", "audio", "cargadores", "accesorios", "gaming", "movilidad", "otros"]
items = sorted([p for p in m if p["estado"] in ("ok", "revisar")], key=lambda p: (orden.index(p["categoria"]), p["marca"] or "", p["producto"]))
os.makedirs(salida, exist_ok=True)
T, L, C, POR = 260, 38, 5, 40
try:
    f = ImageFont.truetype("arial.ttf", 14)  # con tildes (Windows)
except OSError:
    f = ImageFont.load_default()
paginas = [items[i:i + POR] for i in range(0, len(items), POR)]
for n, pag in enumerate(paginas, 1):
    filas = -(-len(pag) // C)
    img = Image.new("RGB", (C * T, filas * (T + L)), (244, 246, 249))
    d = ImageDraw.Draw(img)
    for i, p in enumerate(pag):
        x, y = (i % C) * T, (i // C) * (T + L)
        im = Image.open(os.path.join(fotos, p["slug"] + ".webp")).convert("RGB").resize((T - 8, T - 8), Image.LANCZOS)
        img.paste(im, (x + 4, y + 4))
        nombre = p["producto"][:32] + ("  (revisar)" if p["estado"] == "revisar" else "")
        d.text((x + 6, y + T), nombre, fill=(20, 20, 20) if p["estado"] == "ok" else (170, 70, 0), font=f)
        d.text((x + 6, y + T + 17), (p.get("color") or "")[:32], fill=(100, 100, 100), font=f)
    ruta = os.path.join(salida, f"fotos-pagina-{n}.jpg")
    img.save(ruta, quality=82)
    print(ruta, len(pag))
