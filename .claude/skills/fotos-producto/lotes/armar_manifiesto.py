"""Catálogo propuesto -> manifiesto de fotos (un registro por producto). Si ya existe, conserva lo avanzado.

Uso: python -I armar_manifiesto.py docs/catalogo/catalogo-propuesto.json docs/catalogo/fotos.json
"""
import json
import os
import re
import sys
import unicodedata

OMITIR = {  # modelo por confirmar: no se sabe qué foto buscar
    "iPhone Dúos (por confirmar)": "No se sabe qué producto es 'DÚOS'.",
    "Reloj Tecno": "Falta el modelo del reloj.",
    "Audífonos Honor": "Falta el modelo de los audífonos.",
    "Itel Fit O23 Plus": "No se sabe qué es (¿celular, reloj?).",
    "Itel Fit 020 Plus": "No se sabe qué es (¿celular, reloj?).",
    "Tablet X Pad 30E 4G": "Falta la marca.",
    "Dron DJI (Fly More Combo)": "Falta el modelo del dron.",
}


def slug(s):
    s = s.replace("+", " plus ")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


cat_path, out_path = sys.argv[1], sys.argv[2]
cat = json.load(open(cat_path, encoding="utf-8"))
previo = {}
if os.path.exists(out_path):
    previo = {p["slug"]: p for p in json.load(open(out_path, encoding="utf-8"))["productos"]}

productos = {}
for it in cat["items"]:
    p = productos.setdefault(it["producto"], {
        "slug": slug(it["producto"]), "producto": it["producto"], "marca": it["marca"],
        "categoria": it["categoria"], "subcategoria": it["subcategoria"],
        "condiciones": [], "variantes": [], "filas": [],
    })
    if it["condicion"] not in p["condiciones"]:
        p["condiciones"].append(it["condicion"])
    p["variantes"].append(it["variante"])
    p["filas"].append(it["fila"])

lista = []
for p in sorted(productos.values(), key=lambda p: (p["marca"] or "~", p["categoria"], p["producto"])):
    base = {"estado": "pendiente", "imagen": None, "pagina": None, "color": None, "archivo": None, "avisos": [], "nota": ""}
    if p["producto"] in OMITIR:
        base.update(estado="omitido", nota=OMITIR[p["producto"]])
    viejo = previo.get(p["slug"], {})
    for k in base:
        if k in viejo:
            base[k] = viejo[k]
    lista.append({**p, **base})

slugs = [p["slug"] for p in lista]
assert len(slugs) == len(set(slugs)), "slugs repetidos"
json.dump({"productos": lista}, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
cuenta = {}
for p in lista:
    cuenta[p["estado"]] = cuenta.get(p["estado"], 0) + 1
print("productos", len(lista), cuenta)
