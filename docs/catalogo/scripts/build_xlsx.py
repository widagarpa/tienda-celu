"""catalogo.json -> Excel de revisión del catálogo propuesto (Arial, precio de venta por fórmula).

Uso: build_xlsx.py catalogo-propuesto.json Catalogo_propuesto.xlsx
Lee también fotos.json (en la misma carpeta que el JSON del catálogo) para las columnas de foto y de carga.
Ojo: si el usuario ya editó el Excel, primero hay que pasar sus cambios a los scripts; si no, se pierden.
"""
import json
import os
import sys

import openpyxl
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ganancia import LIMITE_FIJA, TRAMOS_FIJOS, TRAMOS_PORCENTAJE  # noqa: E402
from reglas import (  # noqa: E402
    CATEGORIAS_014, CATEGORIAS_TIENDA, FOTO_LISTA, STOCK_INICIAL, foto_por_producto, motivos_sin_carga,
)

# La API y la web corren el contrato 0.14.0 desde el 2026-12-01 (BACK): las categorías nuevas ya entran en la carga.
EN_TIENDA = CATEGORIAS_TIENDA | CATEGORIAS_014

data = json.load(open(sys.argv[1], encoding="utf-8"))
OUT = sys.argv[2]
# El usuario edita este Excel a mano (acceso directo en su escritorio): no se pisa si tiene cambios sin pasar a git.
if os.path.exists(OUT) and "--forzar" not in sys.argv:
    import subprocess
    if subprocess.run(["git", "diff", "--quiet", "--", os.path.abspath(OUT)], cwd=os.path.dirname(os.path.abspath(OUT))).returncode == 1:
        sys.exit(f"{OUT} tiene cambios del usuario: pásalos a overrides.py / ganancia.py antes de rehacerlo (o usa --forzar).")
fotos = json.load(open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), "fotos.json"), encoding="utf-8"))
foto_de_fila = {f: p for p in fotos["productos"] for f in p["filas"]}
cats = data["categorias"]
label = {k: v["nombre"] for k, v in cats.items()}

F = "Arial"
font = Font(name=F, size=10)
bold = Font(name=F, size=10, bold=True)
head = Font(name=F, size=10, bold=True, color="FFFFFF")
head_fill = PatternFill("solid", start_color="1E3A8A")
input_font = Font(name=F, size=10, color="0000FF", bold=True)
input_fill = PatternFill("solid", start_color="FFFF00")
warn_fill = PatternFill("solid", start_color="FDE7C8")
ok_fill = PatternFill("solid", start_color="E2EFDA")
wrap = Alignment(wrap_text=True, vertical="top")
top = Alignment(vertical="top")
MONEY = '$#,##0;-$#,##0;"-"'
PCT_IN = "0%"
PCT = '0.0%;-0.0%;"-"'


def pesos(n):
    return "$" + f"{n:,}".replace(",", ".")


def texto_foto(p, estado_producto):
    if p["estado"] not in FOTO_LISTA and estado_producto in FOTO_LISTA:
        return "Sin foto propia: usa la del producto" + (f" ({p['nota']})" if p["nota"] else "")
    if p["estado"] == "ok":
        return "Lista" + (f" · {p['nota']}" if p["nota"] else "")
    if p["estado"] == "revisar":
        return "Por revisar: " + "; ".join(p["avisos"]) + (f" ({p['nota']})" if p["nota"] else "")
    return "Falta: " + (p["nota"] or "sin foto")


wb = openpyxl.Workbook()

# ---------------------------------------------------------------------------
# Hoja Catálogo
# ---------------------------------------------------------------------------
ws = wb.active
ws.title = "Catálogo"
ws["A1"] = "Catálogo propuesto – Tienda Celu"
ws["A1"].font = Font(name=F, size=14, bold=True)
ws["A2"] = ("Hecho desde tu archivo Lista_precios_Celu_Pereira.xlsx (lista del mayorista). "
            "Precio de venta = precio de lista + ganancia. Sin redondeo.")
ws["A3"] = ("Revisa la ganancia fila por fila en las columnas amarillas: 'Ganancia %' (ej. 45 %) o 'Ganancia fija' "
            "(ej. 75.000). Si llenas las dos, manda el %. La propuesta sale de tus reglas (hoja 'Decisiones').")
ws["A4"] = ("Las filas con algo en 'Revisar' (naranja) necesitan tu decisión. '¿Primera carga?' dice qué entra ya a la "
            "tienda y, si no, por qué. Puedes cambiar Categoría, Subcategoría, Producto, Variante y Condición.")
for c in ("A2", "A3", "A4"):
    ws[c].font = font
ws["A3"].font = bold

COLS = [  # (encabezado, ancho)
    ("Categoría", 14), ("Subcategoría", 16), ("Marca", 11), ("Producto", 30), ("Variante", 24), ("Condición", 18),
    ("Precio lista (COP)", 13), ("Grupo de ganancia", 20), ("Ganancia %", 10), ("Ganancia fija (COP)", 12),
    ("Precio venta (COP)", 13), ("Ganancia (COP)", 12), ("% sobre la lista", 10), ("¿Primera carga?", 30),
    ("Foto", 32), ("Color en la foto", 14), ("Revisar", 42), ("Notas", 34), ("Nombre en la lista", 30),
    ("Grupo en la lista", 20), ("Fila en la lista", 8),
]
C = {h: i for i, (h, _) in enumerate(COLS, start=1)}
L = {h: get_column_letter(i) for h, i in C.items()}
G, I, J, K, Lg = L["Precio lista (COP)"], L["Ganancia %"], L["Ganancia fija (COP)"], L["Precio venta (COP)"], L["Ganancia (COP)"]

HR = 6
for h, j in C.items():
    c = ws.cell(row=HR, column=j, value=h)
    c.font, c.fill, c.alignment = head, head_fill, Alignment(vertical="center", wrap_text=True)
ws.cell(row=HR, column=C["Ganancia %"]).comment = Comment(
    "Ganancia en %, sobre el precio de lista. Propuesta según tus reglas del 2026-11-25 (hoja Decisiones). "
    "Si llenas % y fija, manda el %.", "Tienda Celu")
ws.cell(row=HR, column=C["Ganancia fija (COP)"]).comment = Comment(
    "Ganancia en pesos que se suma al precio de lista. Propuesta según tus reglas del 2026-11-25 (hoja Decisiones).",
    "Tienda Celu")
ws.cell(row=HR, column=C["¿Primera carga?"]).comment = Comment(
    f"Entra si: no es usado (esos van por el panel), su categoría ya existe en la tienda, el producto tiene "
    f"foto, no tiene nada en 'Revisar' y no se decidió dejarla fuera (repetida…). Se carga con {STOCK_INICIAL} "
    f"unidades.", "Tienda Celu")

items = data["items"]
foto_prod = foto_por_producto(items, foto_de_fila)
r = HR + 1
for it in items:
    foto = foto_de_fila[it["fila"]]
    est_prod = foto_prod[(it["categoria"], it["producto"])]
    motivos = motivos_sin_carga(it, est_prod, EN_TIENDA)
    g = it["ganancia"]
    vals = {
        "Categoría": label[it["categoria"]], "Subcategoría": it["subcategoria"], "Marca": it["marca"],
        "Producto": it["producto"], "Variante": it["variante"], "Condición": it["condicion"],
        "Precio lista (COP)": it["precioLista"], "Grupo de ganancia": g["grupo"] if g else None,
        "Ganancia %": g["valor"] / 100 if g and g["tipo"] == "porcentaje" else None,
        "Ganancia fija (COP)": g["valor"] if g and g["tipo"] == "fija" else None,
        "Precio venta (COP)": f'=IF({G}{r}="","",IF({I}{r}<>"",ROUND({G}{r}*(1+{I}{r}),0),{G}{r}+N({J}{r})))',
        "Ganancia (COP)": f'=IF({K}{r}="","",{K}{r}-{G}{r})',
        "% sobre la lista": f'=IF(OR({G}{r}="",{G}{r}=0),"",{Lg}{r}/{G}{r})',
        "¿Primera carga?": "Sí" if not motivos else "No: " + "; ".join(motivos),
        "Foto": texto_foto(foto, est_prod), "Color en la foto": foto["color"],
        "Revisar": "\n".join(it["revisar"]), "Notas": "\n".join(it["notas"]),
        "Nombre en la lista": it["nombreLista"], "Grupo en la lista": it["grupoLista"], "Fila en la lista": it["fila"],
    }
    for h, v in vals.items():
        c = ws.cell(row=r, column=C[h], value=v)
        c.font = font
        c.alignment = wrap if h in ("Producto", "Variante", "¿Primera carga?", "Foto", "Revisar", "Notas",
                                    "Nombre en la lista") else top
    for h in ("Precio lista (COP)", "Ganancia fija (COP)", "Precio venta (COP)", "Ganancia (COP)"):
        ws.cell(row=r, column=C[h]).number_format = MONEY
    ws.cell(row=r, column=C["Ganancia %"]).number_format = PCT_IN
    ws.cell(row=r, column=C["% sobre la lista"]).number_format = PCT
    for h in ("Ganancia %", "Ganancia fija (COP)"):
        ws.cell(row=r, column=C[h]).font, ws.cell(row=r, column=C[h]).fill = input_font, input_fill
    if it["precioLista"] is None:  # sin precio: que lo escriba
        ws.cell(row=r, column=C["Precio lista (COP)"]).font = input_font
        ws.cell(row=r, column=C["Precio lista (COP)"]).fill = input_fill
    if it["revisar"]:
        ws.cell(row=r, column=C["Revisar"]).fill = warn_fill
    if not motivos:
        ws.cell(row=r, column=C["¿Primera carga?"]).fill = ok_fill
    r += 1
last = r - 1

for h, w in COLS:
    ws.column_dimensions[L[h]].width = w
ws.freeze_panes = f"E{HR + 1}"
ws.auto_filter.ref = f"A{HR}:{get_column_letter(len(COLS))}{last}"
ws.row_dimensions[HR].height = 30

# Listas desplegables y ayudas al escribir
dv_cat = DataValidation(type="list", formula1=f"'Categorías'!$H$2:$H${1 + len(cats)}", allow_blank=False)
dv_cond = DataValidation(type="list", formula1='"Nuevo,Usado,Usado (CPO)"', allow_blank=False)
dv_pct = DataValidation(type="decimal", operator="between", formula1="0", formula2="10", allow_blank=True,
                        showInputMessage=True, promptTitle="Ganancia %",
                        prompt="Porcentaje sobre el precio de lista, por ejemplo 45 %. Si llenas % y fija, manda el %.",
                        showErrorMessage=True, errorTitle="Ganancia %", error="Escribe un porcentaje, por ejemplo 45 %.")
dv_fija = DataValidation(type="whole", operator="greaterThanOrEqual", formula1="0", allow_blank=True,
                         showInputMessage=True, promptTitle="Ganancia fija",
                         prompt="Pesos que se suman al precio de lista, por ejemplo 75000.",
                         showErrorMessage=True, errorTitle="Ganancia fija", error="Escribe un valor en pesos, sin decimales.")
for dv in (dv_cat, dv_cond, dv_pct, dv_fija):
    ws.add_data_validation(dv)
dv_cat.add(f"{L['Categoría']}{HR + 1}:{L['Categoría']}{last}")
dv_cond.add(f"{L['Condición']}{HR + 1}:{L['Condición']}{last}")
dv_pct.add(f"{I}{HR + 1}:{I}{last}")
dv_fija.add(f"{J}{HR + 1}:{J}{last}")

# ---------------------------------------------------------------------------
# Hoja Categorías (conteos por fórmula sobre la hoja Catálogo)
# ---------------------------------------------------------------------------
wc = wb.create_sheet("Categorías")
hdr = ["Categoría", "Subcategoría", "Filas (variantes)", "Código para la tienda", "¿Ya existe en la tienda?",
       "Entran en la primera carga"]
for j, h in enumerate(hdr, start=1):
    c = wc.cell(row=1, column=j, value=h)
    c.font, c.fill = head, head_fill
rng = lambda h: f"'Catálogo'!${L[h]}${HR + 1}:${L[h]}${last}"  # noqa: E731
rr = 2
for k, v in cats.items():
    for sub in v["subcategorias"]:
        wc.cell(row=rr, column=1, value=v["nombre"]).font = font
        wc.cell(row=rr, column=2, value=sub).font = font
        wc.cell(row=rr, column=3, value=f"=COUNTIFS({rng('Categoría')},A{rr},{rng('Subcategoría')},B{rr})").font = font
        wc.cell(row=rr, column=4, value=k).font = font
        wc.cell(row=rr, column=5, value="Sí" if k in EN_TIENDA else "No: la tienda no tiene esta categoría").font = font
        wc.cell(row=rr, column=6, value=f'=COUNTIFS({rng("Categoría")},A{rr},{rng("Subcategoría")},B{rr},'
                                        f'{rng("¿Primera carga?")},"Sí")').font = font
        rr += 1
wc.cell(row=rr, column=2, value="Total").font = bold
wc.cell(row=rr, column=3, value=f"=SUM(C2:C{rr - 1})").font = bold
wc.cell(row=rr, column=6, value=f"=SUM(F2:F{rr - 1})").font = bold
wc.cell(row=rr + 1, column=2, value="Filas en el catálogo").font = font
wc.cell(row=rr + 1, column=3, value=f"=COUNTA('Catálogo'!$D${HR + 1}:$D${last})").font = font
# Lista de categorías para el desplegable
wc.cell(row=1, column=8, value="Lista de categorías").font = head
wc.cell(row=1, column=8).fill = head_fill
for i, v in enumerate(cats.values(), start=2):
    wc.cell(row=i, column=8, value=v["nombre"]).font = font
for col, w in zip("ABCDEFGH", (22, 22, 16, 22, 34, 16, 3, 24)):
    wc.column_dimensions[col].width = w
wc.freeze_panes = "A2"

# ---------------------------------------------------------------------------
# Hoja Decisiones
# ---------------------------------------------------------------------------
wd = wb.create_sheet("Decisiones")
wd["A1"] = "Decisiones del catálogo"
wd["A1"].font = Font(name=F, size=14, bold=True)
FECHA = "2026-11-25"
decisiones = [
    ("Unidades disponibles", f"{STOCK_INICIAL} unidades de cada producto, por ahora. Después se ajustan en el panel.",
     "Decidido", FECHA),
    ("Ganancia", "Celulares y tablets: fija según la gama (baja $50.000 o $75.000; media $75.000 a $100.000; tope de "
     "gama $100.000 a $200.000). Lo demás: 33 %, 45 % o 65 %; desde $500.000, fija como los celulares (así nada "
     "queda más caro que algo que en la lista cuesta más). Sin redondeo. Abajo está la propuesta inicial; se revisa "
     "fila por fila en la hoja Catálogo.", "Decidido: falta revisar fila por fila", FECHA),
    ("CPO (certificados)", "Se publican como usado grado A con 100 % de batería.", "Decidido", FECHA),
    ("Usados", "No entran en la carga del catálogo: se cargan desde el panel cuando cada unidad "
     "esté en la tienda, con su grado, su batería y fotos reales.", "Decidido", FECHA),
    ("Categorías nuevas", "Tablets, Computadores, Relojes y bandas, Movilidad eléctrica y Más tecnología, con "
     "subcategorías, están en la tienda desde el 2026-12-01 (contrato 0.14.0, del BACK). Entran en la carga como las "
     "demás.", "Hecho", "2026-12-01"),
    ("Filas por revisar", f"Revisadas con el usuario el {FECHA} (ver DECISIONES.md). Quedan "
     f"{sum(1 for it in items if it['revisar'])}: en la hoja Catálogo, filtra la columna 'Revisar'.", "Pendiente", None),
    ("Colores de las fotos", "La lista casi nunca dice el color: la foto usa el que publica la marca (columna 'Color "
     "en la foto'). Avisa dónde no sea el que vendes.", "Pendiente", None),
    ("Productos sin foto", "20 productos sin foto; ninguna foto por revisar (columna 'Foto' y FOTOS.md).",
     "Pendiente", None),
]
for j, h in enumerate(("Tema", "Decisión", "Estado", "Fecha"), start=1):
    c = wd.cell(row=3, column=j, value=h)
    c.font, c.fill = head, head_fill
for i, row in enumerate(decisiones, start=4):
    for j, v in enumerate(row, start=1):
        c = wd.cell(row=i, column=j, value=v)
        c.font = bold if j == 1 else font
        c.alignment = wrap if j == 2 else top
    if row[2] == "Pendiente":
        wd.cell(row=i, column=3).fill = warn_fill

rr = 4 + len(decisiones) + 1
wd.cell(row=rr, column=1, value="Ganancia propuesta (punto de partida)").font = Font(name=F, size=12, bold=True)
rr += 1
for j, h in enumerate(("Precio de lista", f"Celulares, tablets, y lo demás desde {pesos(LIMITE_FIJA)}"), start=1):
    c = wd.cell(row=rr, column=j, value=h)
    c.font, c.fill = head, head_fill
desde = 0
for tope, gama, valor in TRAMOS_FIJOS:
    rr += 1
    txt = f"Menos de {pesos(tope)}" if desde == 0 else (f"{pesos(desde)} a {pesos(tope - 1)}" if tope else
                                                       f"{pesos(desde)} o más")
    wd.cell(row=rr, column=1, value=txt).font = font
    wd.cell(row=rr, column=2, value=f"{pesos(valor)} ({gama})").font = font
    desde = tope
rr += 2
for j, h in enumerate(("Precio de lista", f"Lo demás, por debajo de {pesos(LIMITE_FIJA)}"), start=1):
    c = wd.cell(row=rr, column=j, value=h)
    c.font, c.fill = head, head_fill
desde = 0
for hasta, pct in TRAMOS_PORCENTAJE:
    rr += 1
    txt = f"Hasta {pesos(hasta)}" if desde == 0 else f"{pesos(desde + 1)} a {pesos(hasta)}"
    wd.cell(row=rr, column=1, value=txt).font = font
    wd.cell(row=rr, column=2, value=f"{pct} %").font = font
    desde = hasta
wd.column_dimensions["A"].width = 30
wd.column_dimensions["B"].width = 90
wd.column_dimensions["C"].width = 28
wd.column_dimensions["D"].width = 12

# Sin valores guardados (openpyxl no calcula): que Excel recalcule todo al abrir.
wb.calculation.fullCalcOnLoad = True
wb.save(OUT)
print("ok", OUT, "filas", last - HR, "primera carga",
      sum(1 for it in items if not motivos_sin_carga(it, foto_prod[(it["categoria"], it["producto"])], EN_TIENDA)))
