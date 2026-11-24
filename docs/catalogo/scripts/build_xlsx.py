"""catalogo.json -> Excel de revisión del catálogo propuesto (Arial, precio de venta por fórmula)."""
import json
import sys

import openpyxl
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

data = json.load(open(sys.argv[1], encoding="utf-8"))
OUT = sys.argv[2]
cats = data["categorias"]
label = {k: v["nombre"] for k, v in cats.items()}
EXISTENTES = {"celulares", "forros", "vidrios", "cargadores", "audio", "gaming", "accesorios"}

F = "Arial"
font = Font(name=F, size=10)
bold = Font(name=F, size=10, bold=True)
head = Font(name=F, size=10, bold=True, color="FFFFFF")
head_fill = PatternFill("solid", start_color="1E3A8A")
input_font = Font(name=F, size=10, color="0000FF", bold=True)
input_fill = PatternFill("solid", start_color="FFFF00")
warn_fill = PatternFill("solid", start_color="FDE7C8")
wrap = Alignment(wrap_text=True, vertical="top")
top = Alignment(vertical="top")
MONEY = '$#,##0;-$#,##0;"-"'

wb = openpyxl.Workbook()

# ---------------------------------------------------------------------------
# Hoja Catálogo
# ---------------------------------------------------------------------------
ws = wb.active
ws.title = "Catálogo"
ws["A1"] = "Catálogo propuesto – Tienda Celu"
ws["A1"].font = Font(name=F, size=14, bold=True)
ws["A2"] = ("Hecho desde tu archivo Lista_precios_Celu_Pereira.xlsx (lista del mayorista). "
            "Precio de venta = precio de la lista + ganancia, como en tu archivo.")
ws["A3"] = "Ganancia por producto (COP)"
ws["A3"].font = bold
ws["C3"] = data["ganancia"]
ws["C3"].font = input_font
ws["C3"].fill = input_fill
ws["C3"].number_format = MONEY
ws["C3"].comment = Comment("Viene de tu lista (celda C2 de la hoja 'Lista de precios'). Cámbiala y se recalculan los precios de venta.", "Tienda Celu")
ws["D3"] = "← celda para cambiar: todos los precios de venta se recalculan"
ws["A4"] = ("Puedes cambiar: Categoría, Subcategoría, Producto, Variante y Condición. "
            "Las filas con algo en 'Revisar' (fondo naranja) necesitan tu decisión antes de publicarlas.")
for c in ("A2", "D3", "A4"):
    ws[c].font = font

headers = ["Categoría", "Subcategoría", "Marca", "Producto", "Variante", "Condición", "Precio lista (COP)",
           "Precio venta (COP)", "Revisar", "Notas", "Nombre en la lista", "Grupo en la lista", "Fila en la lista"]
HR = 6
for j, h in enumerate(headers, start=1):
    c = ws.cell(row=HR, column=j, value=h)
    c.font, c.fill, c.alignment = head, head_fill, Alignment(vertical="center", wrap_text=True)

items = data["items"]
r = HR + 1
for it in items:
    vals = [label[it["categoria"]], it["subcategoria"], it["marca"], it["producto"], it["variante"], it["condicion"],
            it["precioLista"], None, "\n".join(it["revisar"]), "\n".join(it["notas"]), it["nombreLista"],
            it["grupoLista"], it["fila"]]
    for j, v in enumerate(vals, start=1):
        c = ws.cell(row=r, column=j, value=v)
        c.font = font
        c.alignment = wrap if j in (4, 5, 9, 10, 11) else top
    ws.cell(row=r, column=8, value=f'=IF(G{r}="","",G{r}+$C$3)').font = font
    for col in (7, 8):
        ws.cell(row=r, column=col).number_format = MONEY
    if it["revisar"]:
        ws.cell(row=r, column=9).fill = warn_fill
    r += 1
last = r - 1

widths = [16, 18, 13, 34, 30, 20, 14, 14, 42, 34, 34, 22, 9]
for j, w in enumerate(widths, start=1):
    ws.column_dimensions[openpyxl.utils.get_column_letter(j)].width = w
ws.freeze_panes = f"A{HR + 1}"
ws.auto_filter.ref = f"A{HR}:M{last}"
ws.row_dimensions[HR].height = 30

# Listas desplegables (Categoría y Condición)
dv_cat = DataValidation(type="list", formula1=f"'Categorías'!$G$2:$G${1 + len(cats)}", allow_blank=False)
dv_cond = DataValidation(type="list", formula1='"Nuevo,Reacondicionado,Reacondicionado (CPO)"', allow_blank=False)
ws.add_data_validation(dv_cat)
ws.add_data_validation(dv_cond)
dv_cat.add(f"A{HR + 1}:A{last}")
dv_cond.add(f"F{HR + 1}:F{last}")

# ---------------------------------------------------------------------------
# Hoja Categorías (conteos por fórmula sobre la hoja Catálogo)
# ---------------------------------------------------------------------------
wc = wb.create_sheet("Categorías")
hdr = ["Categoría", "Subcategoría", "Filas (variantes)", "Código para la tienda", "¿Ya existe en la tienda?"]
for j, h in enumerate(hdr, start=1):
    c = wc.cell(row=1, column=j, value=h)
    c.font, c.fill = head, head_fill
rr = 2
for k, v in cats.items():
    for sub in v["subcategorias"]:
        wc.cell(row=rr, column=1, value=v["nombre"]).font = font
        wc.cell(row=rr, column=2, value=sub).font = font
        wc.cell(row=rr, column=3, value=f"=COUNTIFS('Catálogo'!$A${HR + 1}:$A${last},A{rr},'Catálogo'!$B${HR + 1}:$B${last},B{rr})").font = font
        wc.cell(row=rr, column=4, value=k).font = font
        wc.cell(row=rr, column=5, value="Sí" if k in EXISTENTES else "No: categoría nueva").font = font
        rr += 1
wc.cell(row=rr, column=2, value="Total").font = bold
wc.cell(row=rr, column=3, value=f"=SUM(C2:C{rr - 1})").font = bold
wc.cell(row=rr + 1, column=2, value="Filas en el catálogo").font = font
wc.cell(row=rr + 1, column=3, value=f"=COUNTA('Catálogo'!$D${HR + 1}:$D${last})").font = font
# Lista de categorías para el desplegable
wc.cell(row=1, column=7, value="Lista de categorías").font = head
wc.cell(row=1, column=7).fill = head_fill
for i, v in enumerate(cats.values(), start=2):
    wc.cell(row=i, column=7, value=v["nombre"]).font = font
for col, w in zip("ABCDEFG", (22, 22, 16, 22, 24, 3, 24)):
    wc.column_dimensions[col].width = w
wc.freeze_panes = "A2"

# ---------------------------------------------------------------------------
# Hoja Decisiones
# ---------------------------------------------------------------------------
wd = wb.create_sheet("Decisiones")
wd["A1"] = "Decisiones antes de publicar"
wd["A1"].font = Font(name=F, size=14, bold=True)
decisiones = [
    ("Unidades disponibles", "La lista no dice cuántas unidades hay. Sin eso todo saldría 'Agotado'. ¿Se publican como 'Bajo pedido' (llega en X días) o pones las unidades de cada uno?"),
    ("Usados (iPhone, S23 Ultra, Apple Watch)", "Cada unidad necesita su grado (A, B o C), el % de batería y fotos propias. Se cargan en el panel cuando la unidad esté en la tienda."),
    ("CPO (certificados)", "La lista los pone como 'iPhone nuevo'. ¿Se venden como nuevos o como 'reacondicionado certificado'?"),
    ("Ganancia fija", "Con $100.000 fijos, un cable de $30.000 queda en $130.000 y un Z Fold de $7.680.000 gana solo 1,3 %. ¿Se deja así o por rangos de precio?"),
    ("Categorías nuevas", "Tablets, Computadores, Relojes y bandas, Movilidad eléctrica y Más tecnología no existen hoy en la tienda: hay que agregarlas en la tienda y en la API antes de cargar estos productos."),
    ("Filas por revisar", "En la hoja Catálogo, filtra la columna 'Revisar': precios raros, sin precio, repetidos, modelos por confirmar."),
]
wd["A3"], wd["B3"] = "Tema", "Qué hay que decidir"
for c in ("A3", "B3"):
    wd[c].font, wd[c].fill = head, head_fill
for i, (a, b) in enumerate(decisiones, start=4):
    wd.cell(row=i, column=1, value=a).font = bold
    wd.cell(row=i, column=2, value=b).font = font
    wd.cell(row=i, column=2).alignment = wrap
    wd.cell(row=i, column=1).alignment = top
wd.column_dimensions["A"].width = 30
wd.column_dimensions["B"].width = 100

# Sin valores guardados (openpyxl no calcula): que Excel recalcule todo al abrir.
wb.calculation.fullCalcOnLoad = True
wb.save(OUT)
print("ok", OUT, "filas", last - HR)
