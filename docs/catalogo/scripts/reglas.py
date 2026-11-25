"""Qué entra en la primera carga del catálogo y con qué datos (decisiones del 2026-11-25, ver DECISIONES.md)."""

# Categorías que ya existen en la tienda (contrato 0.13.0, `Category` en packages/contracts/src/catalog.ts).
# Las nuevas (tablets, computadores, relojes, movilidad, otros) se agregan aquí solo cuando el BACK avise que la API y
# la web con el contrato 0.14.0 están desplegadas juntas: un producto con una categoría que la web no conoce tumba la
# tienda.
CATEGORIAS_TIENDA = {"celulares", "forros", "vidrios", "cargadores", "audio", "gaming", "accesorios"}

STOCK_INICIAL = 5

# CPO: reacondicionado grado A con 100 % de batería.
CONDICION_CPO = {"type": "reacondicionado", "grade": "A", "batteryHealth": 100}

# Estados de fotos.json que tienen archivo listo para subir.
FOTO_LISTA = {"ok", "revisar"}
_RANGO_FOTO = {"ok": 0, "revisar": 1, "pendiente": 2, "sin-foto": 3, "omitido": 4}


def foto_por_producto(items, foto_de_fila):
    """Mejor estado de foto de cada producto (categoría, producto) entre sus filas.

    La API pide fotos por producto: una variante sin foto propia (ej. "Solo la cabeza" del cargador Samsung 45W)
    se carga con la foto del producto.
    """
    mejor = {}
    for it in items:
        k = (it["categoria"], it["producto"])
        est = foto_de_fila[it["fila"]]["estado"]
        if k not in mejor or _RANGO_FOTO.get(est, 9) < _RANGO_FOTO.get(mejor[k], 9):
            mejor[k] = est
    return mejor


def motivos_sin_carga(item, foto_estado):
    """Por qué una fila no entra en la primera carga (lista vacía = sí entra).

    foto_estado: el del producto (ver foto_por_producto), no solo el de la fila.
    """
    motivos = []
    if item.get("omitir"):
        motivos.append(item["omitir"])
    if item["condicion"] == "Reacondicionado":
        motivos.append("reacondicionado: se carga desde el panel")
    if item["categoria"] not in CATEGORIAS_TIENDA:
        motivos.append("falta la categoría en la tienda")
    if foto_estado not in FOTO_LISTA:
        motivos.append("falta foto")
    if item["revisar"]:
        motivos.append("falta decidir lo de 'Revisar'")
    return motivos
