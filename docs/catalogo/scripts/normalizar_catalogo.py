"""Lista de precios (Excel del mayorista) -> catálogo propuesto para la tienda.

Lee la hoja "Lista de precios", limpia nombres, separa modelo y variante, asigna categoría y
subcategoría, agrupa variantes del mismo modelo, marca lo que el negocio debe revisar y propone la
ganancia de cada fila (reglas en ganancia.py).
Salida: JSON (para importar) en el directorio que se pase como argumento.
"""
import json
import re
import sys
import unicodedata
from collections import OrderedDict

import os

import openpyxl

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ganancia import FIJA_CATEGORIAS, LIMITE_FIJA, TRAMOS_FIJOS, TRAMOS_PORCENTAJE, precio_venta, propuesta  # noqa: E402
from overrides import AMBOS, DECIDIDO, OVR  # noqa: E402

SRC = sys.argv[1]
OUT_JSON = sys.argv[2]

wb = openpyxl.load_workbook(SRC, data_only=True)
ws = wb["Lista de precios"]
rows = []
for i, r in enumerate(ws.iter_rows(min_row=6, values_only=True), start=6):
    if not any(c is not None for c in r):
        continue
    rows.append({"fila": i, "grupo": r[0], "nombre": str(r[1]).strip(), "lista": r[2] if isinstance(r[2], (int, float)) and r[2] > 0 else None, "nota": r[4]})

# ---------------------------------------------------------------------------
# Categorías y subcategorías propuestas
# ---------------------------------------------------------------------------
CATEGORIAS = OrderedDict(
    [
        ("celulares", ("Celulares", ["Smartphones", "Teléfonos básicos"])),
        ("tablets", ("Tablets", ["iPad", "Tablets Android"])),
        ("computadores", ("Computadores", ["MacBook", "Portátiles"])),
        ("relojes", ("Relojes y bandas", ["Smartwatch", "Bandas"])),
        ("audio", ("Audio", ["Audífonos", "Parlantes", "Asistentes de voz"])),
        ("cargadores", ("Cargadores y cables", ["Cargadores", "Cables", "Adaptadores", "Power banks"])),
        ("accesorios", ("Accesorios", ["Para iPad"])),
        ("gaming", ("Gaming", ["Consolas"])),
        ("movilidad", ("Movilidad eléctrica", ["Scooters"])),
        ("otros", ("Más tecnología", ["Drones", "Internet satelital"])),
    ]
)

# Correcciones de escritura de la lista (se anotan en "revisar").
TYPOS = [
    (r"\bXBOS\b", "XBOX"), (r"\bXAIOMI\b", "XIAOMI"), (r"\bNUBUA\b", "NUBIA"), (r"\bAIRPOS\b", "AIRPODS"),
    (r"\bBOSÉ\b", "BOSE"), (r"\bSCOTER\b", "SCOOTER"), (r"\bMOSUE\b", "MOUSE"), (r"\bBLACO\b", "BLANCO"),
    (r"\+\+", "+"), (r"8/255GB", "8/256GB"), (r"\bHOT 70\.", "HOT 70"), (r"499mm", "49MM"),
    (r"10\.000mhp", "10.000 mAh"), (r"\bSERIE\b", "SERIES"),
]

def fix_typos(name):
    fixed = name
    for pat, rep in TYPOS:
        fixed = re.sub(pat, rep, fixed, flags=re.I)
    return fixed

# Palabras con escritura especial al pasar a "Tipo Título".
SPECIAL = {
    "IPHONE": "iPhone", "IPAD": "iPad", "MACBOOK": "MacBook", "AIRPODS": "AirPods", "JBL": "JBL", "HP": "HP",
    "ZTE": "ZTE", "DJI": "DJI", "FE": "FE", "ANC": "ANC", "CPO": "CPO", "5G": "5G", "4G": "4G", "GT": "GT",
    "USB": "USB", "HDMI": "HDMI", "TC": "USB-C", "C": "C", "S": "S", "X": "X", "A16": "A16", "M4": "M4", "M5": "M5",
    "II": "II", "MI": "Mi", "XBOX": "Xbox", "TAB": "Tab", "PAD": "Pad", "MAX": "Max", "PRO": "Pro", "PLUS": "Plus",
    "ULTRA": "Ultra", "LITE": "Lite", "NEO": "Neo", "MINI": "Mini", "AIR": "Air", "SE": "SE", "E": "e",
    "CORE": "Core", "I3": "i3", "W": "W",
}

def title(s):
    out = []
    for w in s.split():
        up = w.upper()
        if up in SPECIAL:
            out.append(SPECIAL[up])
        elif re.fullmatch(r"[A-Z]+\d+[A-Z]*|\d+[A-Z]+", up):  # A07, G06, S25, X9D, 15C, A100C
            out.append(up if not re.fullmatch(r"\d+[A-Z]", up) else up)
        else:
            out.append(w[:1].upper() + w[1:].lower())
    return " ".join(out)

def norm(s):
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().upper()

# ---------------------------------------------------------------------------
# Variante: RAM/almacenamiento, tamaño, SIM, combos y estado
# ---------------------------------------------------------------------------
def split_variant(name):
    s = name
    var = []
    flags = []
    extras = []
    # Combos "+ ESTUCHE", "+ RELOJ"...
    m = re.search(r"\+\s*(.+)$", s)
    if m and not re.search(r"\d+\s*/\s*\d+", m.group(1)):
        extras.append(m.group(1).strip())
        s = s[: m.start()].strip()
    # RAM/almacenamiento "8/256GB", "16/1TB", "8/256"
    m = re.search(r"(\d{1,2})\s*/\s*(\d{2,4}|1)\s*(GB|TB)?\b", s, flags=re.I)
    if m:
        ram, sto, unit = m.group(1), m.group(2), (m.group(3) or "").upper()
        sto_txt = "1 TB" if (sto == "1" or unit == "TB") else f"{sto} GB"
        var.append(f"{ram} GB + {sto_txt}")
        s = (s[: m.start()] + s[m.end():]).strip()
    else:
        m = re.search(r"\b(\d+)\s*(GB|TB)\b", s, flags=re.I)
        if m:
            var.append(f"{m.group(1)} {m.group(2).upper()}")
            s = (s[: m.start()] + s[m.end():]).strip()
        else:
            m = re.search(r"\b(64|128|256|512)\b(?=\s*(FÍSICA|FISICA|CPO|$))", s, flags=re.I)
            if m:
                var.append(f"{m.group(1)} GB")
                s = (s[: m.start()] + s[m.end():]).strip()
    # Tamaño de reloj o pantalla
    m = re.search(r"\b(\d{2})\s*MM\b", s, flags=re.I)
    if m:
        var.append(f"{m.group(1)} mm")
        s = (s[: m.start()] + s[m.end():]).strip()
    m = re.search(r"\b(1[0-5])\s*[”\"]", s)
    if m:
        var.insert(0, f'{m.group(1)}"')
        s = (s[: m.start()] + s[m.end():]).strip()
    # SIM
    if re.search(r"F[ÍI]SICA", s, flags=re.I):
        var.append("SIM física")
        s = re.sub(r"F[ÍI]SICA", "", s, flags=re.I).strip()
    if re.search(r"\bE\s*SIM\b", s, flags=re.I):
        var.append("eSIM")
        s = re.sub(r"\bE\s*SIM\b", "", s, flags=re.I).strip()
    # Estado / detalles
    cond = "Nuevo"
    if re.search(r"\bCPO\b", s, flags=re.I):
        cond = "Reacondicionado (CPO)"
        s = re.sub(r"\bCPO\b", "", s, flags=re.I).strip()
    if re.search(r"\bUSADO\b", s, flags=re.I):
        cond = "Reacondicionado"
        s = re.sub(r"\bUSADO\b(\s+CON CAJA)?", "", s, flags=re.I).strip()
        flags.append("Usado con caja")
    if re.search(r"\(SIN ACTIVAR\)", s, flags=re.I):
        var.append("Sin activar")
        s = re.sub(r"\(SIN ACTIVAR\)", "", s, flags=re.I).strip()
    s = re.sub(r"\s{2,}", " ", s).strip(" -")
    return s, var, extras, cond, flags

# ---------------------------------------------------------------------------
# Marca, categoría y subcategoría
# ---------------------------------------------------------------------------
GROUP_BRAND = {
    "Alcatel": "Alcatel", "Itel": "Itel", "Honor": "Honor", "ZTE": "ZTE", "Motorola": "Motorola", "Infinix": "Infinix",
    "Tecno": "Tecno", "Poco": "Poco", "Realme": "Realme", "Samsung": "Samsung", "Xiaomi": "Xiaomi",
    "Apple – iPad, Mac y teclado": "Apple", "Apple – Accesorios": "Apple", "iPhone nuevo": "Apple", "iPhone usado": "Apple",
    "Antena Starlink": "Starlink", "Producción y contenido": "DJI",
}
NAME_BRAND = [
    ("FLY", "Fly"), ("ALCATEL", "Alcatel"), ("NOKIA", "Nokia"), ("TAB S10", "Samsung"), ("TAB A11", "Samsung"),
    ("XIAOMI", "Xiaomi"), ("TECNO", "Tecno"), ("LENOVO", "Lenovo"), ("HONOR", "Honor"), ("HUAWEI", "Huawei"),
    ("BOSE", "Bose"), ("JBL", "JBL"), ("GO 4", "JBL"), ("GO 5", "JBL"), ("HARMAN", "Harman Kardon"), ("ALEXA", "Amazon"),
    ("HP", "HP"), ("COMPUMAX", "Compumax"), ("XBOX", "Microsoft"), ("NINTENDO", "Nintendo"),
]

def brand_of(group, name):
    n = norm(name)
    for key, b in NAME_BRAND:
        if n.startswith(key) or f" {key}" in f" {n}":
            if group in ("Flechas (teléfonos básicos)", "Tablets", "Sonido original", "Portátiles", "Videojuegos") or (group == "Itel" and b == "Alcatel"):
                return b
    return GROUP_BRAND.get(group, "Por confirmar")

def classify(group, n):
    """(categoría, subcategoría) a partir del grupo de la lista y el nombre normalizado."""
    if group == "Flechas (teléfonos básicos)":
        return "celulares", "Teléfonos básicos"
    if group == "Antena Starlink":
        return "otros", "Internet satelital"
    if group == "Producción y contenido":
        return "otros", "Drones"
    if group == "Tablets":
        return "tablets", "Tablets Android"
    if group == "Portátiles":
        return "computadores", "Portátiles"
    if group == "Videojuegos":
        return "gaming", "Consolas"
    if group == "Sonido original":
        if "ALEXA" in n:
            return "audio", "Asistentes de voz"
        if "BUDS" in n:
            return "audio", "Audífonos"
        return "audio", "Parlantes"
    if group.startswith("Apple – iPad"):
        if "MACBOOK" in n:
            return "computadores", "MacBook"
        if "KEYBOARD" in n:
            return "accesorios", "Para iPad"
        return "tablets", "iPad"
    if "SCOOTER" in n:
        return "movilidad", "Scooters"
    if "WATCH" in n or n.startswith("RELOJ"):
        return "relojes", "Smartwatch"
    if re.search(r"\bBAND\b", n):
        return "relojes", "Bandas"
    if "AIRPODS" in n or "BUDS" in n or "AUDIFONOS" in n:
        return "audio", "Audífonos"
    if "PARLANTE" in n:
        return "audio", "Parlantes"
    if "PENCIL" in n:
        return "accesorios", "Para iPad"
    if "POWER BANK" in n:
        return "cargadores", "Power banks"
    if "CABLE" in n:
        return "cargadores", "Cables"
    if "HDMI" in n:
        return "cargadores", "Adaptadores"
    if "CABEZA" in n or "CARGADOR" in n or "ADAPTADOR" in n:
        return "cargadores", "Cargadores"
    return "celulares", "Smartphones"

# Nombre de producto con la forma en que se busca en Colombia.
def product_name(brand, group, model, cat):
    m = title(model)
    nb = norm(brand)
    if brand == "Apple":
        m = re.sub(r"^Cabeza Original Apple$", "Cargador original (cabeza)", m)
        m = re.sub(r"^Cabeza 40w$", "Cargador 40W (cabeza)", m)
        m = re.sub(r"^Adaptador 20w$", "Cargador 20W USB-C", m)
        return m if m.lower().startswith(("iphone", "ipad", "macbook", "airpods", "apple", "magic")) else f"Apple {m}"
    if brand == "Samsung":
        if cat == "celulares" and not m.upper().startswith("GALAXY"):
            return f"Samsung Galaxy {m}"
        if m.upper().startswith(("GALAXY", "BUDS")):
            return f"Samsung {m if m.upper().startswith('GALAXY') else 'Galaxy ' + m}"
        return f"Samsung {m}"
    if brand == "Xiaomi":
        if m.upper().startswith(("NOTE ",)):
            return f"Xiaomi Redmi {m}"
        if m.upper().startswith(("BAND", "BUDS")) and not m.upper().startswith("REDMI"):
            return f"Xiaomi {'Redmi ' if m.upper().startswith('BUDS') else 'Smart '}{m}"
        if m.upper().startswith("SCOOTER"):
            return f"Xiaomi Electric {m}"
        return m if m.upper().startswith("XIAOMI") else f"Xiaomi {m}"
    if brand == "Poco":
        return m if m.upper().startswith("POCO") else f"Poco {m}"
    if brand == "Motorola":
        return f"Motorola {m}" if m.upper().startswith("MOTO") else f"Motorola Moto {m}"
    if brand == "Microsoft":
        return m
    if brand in ("JBL", "Bose", "Harman Kardon", "Lenovo", "HP", "Compumax", "Huawei", "Nintendo", "Fly", "Nokia", "Alcatel", "Tecno", "Honor"):
        return m if norm(m).startswith(nb) else f"{brand} {m}"
    if brand == "Amazon":
        return m.replace("Alexa", "Amazon Echo").replace("Echo Echo", "Echo")
    return m if norm(m).startswith(nb) else f"{brand} {m}"

# ---------------------------------------------------------------------------
items = []
seen = {}
for r in rows:
    raw = r["nombre"]
    fixed = fix_typos(raw)
    model, var, extras, cond, flags = split_variant(fixed)
    group = r["grupo"]
    if group == "iPhone usado":
        cond = "Reacondicionado"
    n = norm(model)
    brand = brand_of(group, fixed)
    cat, sub = classify(group, n)
    name = product_name(brand, group, model, cat)
    revisar = []
    ov = OVR.get(raw)
    if ov:
        name = ov[0]
        if ov[1] is not None:
            var, extras = [ov[1]], []
        revisar.extend(ov[2])
    if raw in AMBOS:
        name = AMBOS[raw][0]
    # Cada CPO es un producto aparte ("iPhone 13 CPO"): la garantía va por producto y la del CPO es de 6 meses.
    if cond == "Reacondicionado (CPO)" and not name.endswith(" CPO"):
        name = f"{name} CPO"
    dec = DECIDIDO.get(r["fila"]) or DECIDIDO.get(raw) or {}
    brand = dec.get("marca", brand)
    cat, sub = dec.get("categoria", cat), dec.get("subcategoria", sub)
    lista = dec.get("precioLista", r["lista"])
    notas = []
    if fixed != raw or (ov and ov[0] != title(model)) or raw in AMBOS:
        notas.append("Nombre ajustado (el original está en 'Nombre en la lista')")
    if dec.get("nota"):
        notas.append(dec["nota"])
    if lista is None:
        revisar.append("Sin precio en la lista")
    nota = (r["nota"] or "").strip()
    if nota and nota.lower() != "sin precio en la lista":
        notas.append(f"Nota de la lista: {nota}")
    if re.search(r"\busado\b", nota, flags=re.I):
        cond = "Reacondicionado"
    if re.search(r"open box", nota, flags=re.I):
        revisar.append("Open box (caja abierta): ¿se vende como nuevo?")
    if re.search(r"revisar precio", nota, flags=re.I):
        revisar.append("Revisar precio (la lista trae otro valor)")
    # Decidido el 2026-11-25 (DECISIONES.md): ya no se preguntan.
    if cond == "Reacondicionado":
        notas.append("Reacondicionado: se carga desde el panel al tener la unidad (grado, batería y fotos reales)")
    if cond == "Reacondicionado (CPO)":
        notas.append("CPO: sale como reacondicionado grado A con 100 % de batería")
    if brand == "Por confirmar":
        revisar.append("Marca por confirmar")
    if extras:
        var.append("Incluye " + " y ".join(title(e).lower() for e in extras))
    key = (norm(name), cond)
    vkey = (key, " · ".join(var))
    if vkey in seen:
        revisar.append(f"Repetido (fila {seen[vkey]})")
    seen.setdefault(vkey, r["fila"])
    items.append({
        "fila": r["fila"], "grupoLista": group, "nombreLista": raw, "categoria": cat, "subcategoria": sub,
        "marca": brand, "producto": name, "variante": " · ".join(var) or "Única", "condicion": cond,
        "precioLista": lista, "revisar": list(dict.fromkeys(revisar)),
        "notas": list(dict.fromkeys(notas + flags)),
        **({"omitir": dec["omitir"]} if dec.get("omitir") else {}),
    })
    if raw in AMBOS:  # la misma fila, publicada también como el otro modelo
        base = items[-1]
        base["notas"].append(f"Misma fila de la lista para {' y '.join(AMBOS[raw])}: no se sabe cuál es y se publican "
                             f"los dos con el mismo precio (usuario, 2026-11-25)")
        for k, otro in enumerate(AMBOS[raw][1:]):
            copia = json.loads(json.dumps(base))
            copia.update(fila=f"{r['fila']}{'bcdefg'[k]}", producto=otro)
            items.append(copia)

def capacidad(v):
    """Almacenamiento en GB de una variante ("8 GB + 256 GB" -> 256, "1 TB" -> 1024)."""
    m = re.search(r"\+\s*(\d+)\s*(GB|TB)\b", v) or re.search(r"(\d+)\s*(GB|TB)\b", v)
    if not m:
        return None
    n = int(m.group(1))
    return n * 1024 if m.group(2) == "TB" else n


grupos = OrderedDict()
for it in items:
    grupos.setdefault((it["producto"], it["condicion"]), []).append(it)
for (_prod, _cond), vs in grupos.items():
    con = [(capacidad(v["variante"]), v) for v in vs if v["precioLista"] and capacidad(v["variante"])]
    for a in con:
        for b in con:
            if a[0] < b[0] and a[1]["precioLista"] >= b[1]["precioLista"]:
                msg = f"Precio raro: {b[1]['variante']} cuesta igual o menos que {a[1]['variante']}"
                for v in (a[1], b[1]):
                    if msg not in v["revisar"]:
                        v["revisar"].append(msg)

for it in items:
    it["ganancia"] = propuesta(it)
    it["precioVenta"] = precio_venta(it["precioLista"], it["ganancia"])


def pesos(n):
    return "$ " + f"{n:,}".replace(",", ".")


# Ganancia que deja un producto más caro que otro de la misma subcategoría que en la lista cuesta más
# (pasa en el límite entre % y ganancia fija).
por_sub = OrderedDict()
for it in items:
    if it["precioVenta"] and not it.get("omitir"):
        por_sub.setdefault((it["categoria"], it["subcategoria"]), []).append(it)
for vs in por_sub.values():
    for a in vs:
        mas_baratos = [b for b in vs if b["precioLista"] > a["precioLista"] and b["precioVenta"] < a["precioVenta"]]
        if mas_baratos:
            b = min(mas_baratos, key=lambda x: x["precioVenta"])
            a["revisar"].append(f"Ganancia: queda en {pesos(a['precioVenta'])}, más caro que {b['producto']} "
                                f"({pesos(b['precioVenta'])}), que en la lista cuesta más")

# Lo que ya decidió el usuario deja de estar en "Revisar".
for it in items:
    dec = DECIDIDO.get(it["fila"]) or DECIDIDO.get(it["nombreLista"]) or {}
    for pref in dec.get("resuelve", []):
        it["revisar"] = [t for t in it["revisar"] if not t.startswith(pref)]

# Reacondicionados: van por el panel y el precio se pone al cargar cada unidad, así que sus avisos pasan a "Notas".
for it in items:
    if it["condicion"] == "Reacondicionado" and it["revisar"]:
        it["notas"].extend(f"Al cargar la unidad: {t}" for t in it["revisar"])
        it["revisar"] = []

reglas_ganancia = {
    "fijaDesde": LIMITE_FIJA,
    "categoriasFijas": list(FIJA_CATEGORIAS),
    "fija": [{"menorQue": t, "gama": g, "ganancia": v} for t, g, v in TRAMOS_FIJOS],
    "porcentaje": [{"hasta": h, "porcentaje": p} for h, p in TRAMOS_PORCENTAJE],
}
json.dump({"reglasGanancia": reglas_ganancia,
           "categorias": {k: {"nombre": v[0], "subcategorias": v[1]} for k, v in CATEGORIAS.items()}, "items": items},
          open(OUT_JSON, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
productos = OrderedDict()
for it in items:
    productos.setdefault((it["categoria"], it["producto"], it["condicion"]), []).append(it)
print(f"filas={len(items)} productos={len(productos)} con avisos={sum(1 for i in items if i['revisar'])}")
