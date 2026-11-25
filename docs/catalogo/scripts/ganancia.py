"""Ganancia propuesta para cada fila del catálogo (decisión del usuario del 2026-11-25, ver DECISIONES.md).

- Celulares y tablets: ganancia fija según la gama (baja $50.000 o $75.000, media de $75.000 a $100.000, tope de
  gama de $100.000 a $200.000). La gama se propone por el precio de lista.
- Lo demás que cuesta $500.000 o más en la lista: fija, igual que los celulares.
- Lo demás: 65 %, 45 % o 33 % sobre el precio de lista.
- Sin redondeo.
Las tablets y el "desde $500.000" se decidieron para que nada quede más caro que algo que en la lista cuesta más.

Es solo el punto de partida: el usuario la revisa fila por fila en el Excel. Lo que cambie se anota en
GANANCIA_FILAS para que no se pierda al rehacer el Excel.
"""
import re
from decimal import ROUND_HALF_UP, Decimal

LIMITE_FIJA = 500_000  # desde este precio de lista, todo lleva ganancia fija

# Categorías que siempre llevan ganancia fija por gama -> cómo se nombra el grupo en el Excel.
FIJA_CATEGORIAS = {"celulares": "Celular", "tablets": "Tablet"}

# (precio de lista menor que, gama, ganancia en COP). None = sin tope.
TRAMOS_FIJOS = [
    (300_000, "gama baja", 50_000),
    (600_000, "gama baja", 75_000),
    (1_200_000, "gama media", 75_000),
    (2_000_000, "gama media", 100_000),
    (3_000_000, "tope de gama", 100_000),
    (5_000_000, "tope de gama", 150_000),
    (None, "tope de gama", 200_000),
]

# (precio de lista hasta, porcentaje). Para lo demás que cuesta menos de LIMITE_FIJA.
TRAMOS_PORCENTAJE = [(100_000, 65), (300_000, 45), (LIMITE_FIJA - 1, 33)]

# Correcciones del usuario, fila por fila: nombre exacto en la lista -> pesos (75000) o porcentaje ("45 %").
GANANCIA_FILAS: dict = {}


def _fija(lista):
    for tope, gama, valor in TRAMOS_FIJOS:
        if tope is None or lista < tope:
            return gama, valor
    raise AssertionError("TRAMOS_FIJOS debe terminar en un tramo sin tope")


def propuesta(item):
    """{"grupo", "tipo": "fija" | "porcentaje", "valor"} para la fila, o None si no tiene precio de lista."""
    lista = item["precioLista"]
    if not lista:
        return None
    if item["categoria"] in FIJA_CATEGORIAS:
        gama, valor = _fija(lista)
        res = {"grupo": f"{FIJA_CATEGORIAS[item['categoria']]} {gama}", "tipo": "fija", "valor": valor}
    elif lista >= LIMITE_FIJA:
        limite = "$" + f"{LIMITE_FIJA:,}".replace(",", ".")
        res = {"grupo": f"Fija (desde {limite})", "tipo": "fija", "valor": _fija(lista)[1]}
    else:
        pct = next(p for hasta, p in TRAMOS_PORCENTAJE if lista <= hasta)
        res = {"grupo": "Porcentaje", "tipo": "porcentaje", "valor": pct}
    corr = GANANCIA_FILAS.get(item["nombreLista"])
    if corr is not None:
        if isinstance(corr, str):
            m = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*%\s*", corr)
            if not m:
                raise ValueError(f"Ganancia mal escrita para {item['nombreLista']!r}: {corr!r} (usa 45 o '45 %')")
            pct = Decimal(m.group(1).replace(",", "."))
            res.update(tipo="porcentaje", valor=int(pct) if pct == pct.to_integral_value() else float(pct))
        else:
            res.update(tipo="fija", valor=int(corr))
        res["corregida"] = True
    return res


def precio_venta(lista, ganancia):
    """Precio de venta en COP (entero, sin redondeo comercial). Igual a la fórmula del Excel."""
    if not lista or not ganancia:
        return None
    if ganancia["tipo"] == "fija":
        return lista + ganancia["valor"]
    venta = Decimal(lista) * (100 + Decimal(str(ganancia["valor"]))) / 100
    return int(venta.quantize(Decimal(1), rounding=ROUND_HALF_UP))
