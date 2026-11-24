"""Anota en el manifiesto la foto elegida para cada producto.

Entrada por stdin, una línea por producto, campos separados por "|" (pueden ir vacíos):
  slug | url de la imagen (ya en alta) | página de donde sale | color (opcional) | nota (opcional)
Una url "-" marca el producto como sin foto, con la nota como motivo.

Uso: python -I poner_url.py docs/catalogo/fotos.json < lineas.txt
"""
import json
import sys

path = sys.argv[1]
man = json.load(open(path, encoding="utf-8"))
por_slug = {p["slug"]: p for p in man["productos"]}
n, errores = 0, []
for linea in sys.stdin.read().splitlines():
    if not linea.strip() or linea.lstrip().startswith("#"):
        continue
    partes = [x.strip() for x in linea.split("|")]  # campos vacíos permitidos: "a | b | | | nota"
    partes += [""] * (5 - len(partes))
    s, url, pagina, color, nota = partes[:5]
    p = por_slug.get(s)
    if not p:
        errores.append(s)
        continue
    if url == "-":
        p.update(estado="sin-foto", imagen=None, nota=nota or p["nota"])
    else:
        p.update(estado="url", imagen=url, pagina=pagina or None, color=color or None, avisos=[])
        if nota:
            p["nota"] = nota
    n += 1
json.dump(man, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("anotados", n, "| slugs desconocidos:", errores or "ninguno")
