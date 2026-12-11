"""Qué entra en la primera carga del catálogo y con qué datos (decisiones del 2026-11-25, ver DECISIONES.md)."""

# Categorías que ya existen en la tienda (contrato 0.13.0, `Category` en packages/contracts/src/catalog.ts).
# Las nuevas (tablets, computadores, relojes, movilidad, otros) se agregan aquí solo cuando el BACK avise que la API y
# la web con el contrato 0.14.0 están desplegadas juntas: un producto con una categoría que la web no conoce tumba la
# tienda.
CATEGORIAS_TIENDA = {"celulares", "forros", "vidrios", "cargadores", "audio", "gaming", "accesorios"}

# Contrato 0.14.0 (BACK, feat/back d62ac86): categorías nuevas y subcategoría. cargar_catalogo.py las usa solo si la
# API ya las acepta (lo prueba pidiendo category=tablets), así que con una API 0.13.0 todo sigue igual.
CATEGORIAS_014 = {"tablets", "computadores", "relojes", "movilidad", "otros"}

# Subcategoría: nombre en el catálogo -> clave de la API (se manda la clave, nunca el nombre). Estuches (clave `forros`) y vidrios no
# llevan subcategoría.
SUBCATEGORIA = {
    ("celulares", "Smartphones"): "smartphones", ("celulares", "Teléfonos básicos"): "telefonos-basicos",
    ("cargadores", "Cargadores"): "cargadores", ("cargadores", "Cables"): "cables",
    ("cargadores", "Adaptadores"): "adaptadores", ("cargadores", "Power banks"): "power-banks",
    ("audio", "Audífonos"): "audifonos", ("audio", "Parlantes"): "parlantes",
    ("audio", "Asistentes de voz"): "asistentes-de-voz", ("gaming", "Consolas"): "consolas",
    ("accesorios", "Para iPad"): "para-ipad", ("tablets", "iPad"): "ipad", ("tablets", "Tablets Android"): "tablets-android",
    ("computadores", "MacBook"): "macbook", ("computadores", "Portátiles"): "portatiles",
    ("relojes", "Smartwatch"): "smartwatch", ("relojes", "Bandas"): "bandas", ("movilidad", "Scooters"): "scooters",
    ("otros", "Drones"): "drones", ("otros", "Internet satelital"): "internet-satelital",
}

STOCK_INICIAL = 5

# CPO: usado grado A con 100 % de batería. Cada CPO es un producto aparte ("iPhone 13 CPO"), porque la
# garantía va por producto y la del CPO no es la del nuevo.
# "reacondicionado" es el valor interno del contrato: no cambia (la tienda lo muestra como "usado", 2026-12-02).
CONDICION_CPO = {"type": "reacondicionado", "grade": "A", "batteryHealth": 100}

# Garantía en meses según la condición (usuario, 2026-11-25): lo nuevo 1 año; lo usado y el CPO, 6 meses.
GARANTIA_MESES = {"nuevo": 12, "reacondicionado": 6}

# Conector que entra al celular (cables y audífonos de cable), para el filtro "¿Cuál es tu celular?". Lo que no está
# aquí no depende de un conector: cabezas de cargador, power bank, parlantes…
CONECTOR = {
    "Cable Apple USB-C a Lightning": "lightning",
    "Cable Apple USB-C a USB-C": "usb_c",
    "Cable Samsung USB-C a USB-C": "usb_c",
    "Apple EarPods USB-C": "usb_c",
    "Adaptador Apple USB-C a HDMI": "usb_c",
    # Es un cargador de MacBook (USB-C): sin conector salía para todos los celulares en "Mi celu" (FRONT, 2026-11-25).
    "Cargador Apple 140W para MacBook": "usb_c",
}


def calidad(categoria):
    """Como el panel: lo que no es celular va como "original" (la lista dice "original" y son de marca)."""
    return None if categoria == "celulares" else "original"


def etiqueta(item):
    """Texto de la variante en la tienda. Lo de CPO ya lo dice el nombre del producto."""
    return item["variante"]


def condicion(item):
    """Condición de la variante para la API (contrato `Condition`)."""
    if item["condicion"] == "Nuevo":
        return {"type": "nuevo"}
    if item["condicion"] == "Usado (CPO)":
        return dict(CONDICION_CPO)
    raise ValueError(f"Fila {item['fila']}: los usados se cargan desde el panel, no con el script")


def garantia(filas):
    """Meses de garantía de un producto. Todas sus filas deben tener la misma condición."""
    tipos = {condicion(it)["type"] for it in filas}
    if len(tipos) != 1:
        raise ValueError(f"{filas[0]['producto']}: mezcla nuevo y usado; la garantía va por producto")
    return GARANTIA_MESES[tipos.pop()]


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


def motivos_sin_carga(item, foto_estado, categorias=CATEGORIAS_TIENDA):
    """Por qué una fila no entra en la primera carga (lista vacía = sí entra).

    foto_estado: el del producto (ver foto_por_producto), no solo el de la fila.
    categorias: las que acepta la API (con 0.14.0 se suman CATEGORIAS_014).
    """
    motivos = []
    if item.get("omitir"):
        motivos.append(item["omitir"])
    if item["condicion"] == "Usado":
        motivos.append("usado: se carga desde el panel")
    if item["categoria"] not in categorias:
        motivos.append("falta la categoría en la tienda")
    if foto_estado not in FOTO_LISTA:
        motivos.append("falta foto")
    if item["revisar"]:
        motivos.append("falta decidir lo de 'Revisar'")
    return motivos


# Conector de los iPhone (Apple lo publica): del 15 en adelante USB-C, antes Lightning. De las otras marcas la lista no
# lo dice: el modelo queda sin conector hasta que se ponga en el panel (usuario, 2026-12-11).
def _conector_iphone(nombre):
    import re
    m = re.match(r"iPhone (\d+)", nombre)
    if m:
        return "usb_c" if int(m.group(1)) >= 15 else "lightning"
    return "usb_c" if nombre.startswith("iPhone") else None  # iPhone Duo (2026)


def modelo_celular(item):
    """Modelo de celular ("¿Cuál es tu celular?") de una fila de celulares: marca aparte, sin " CPO".

    "Samsung Galaxy A07" -> Samsung / "Galaxy A07"; "Nokia 110" y "Xiaomi 17 Ultra" quedan enteros (sin la marca
    sería solo un número).
    """
    marca, nombre = item["marca"], item["producto"].removesuffix(" CPO")
    resto = nombre[len(marca):].strip() if nombre.lower().startswith(marca.lower() + " ") else ""
    if resto[:1].isalpha():
        nombre = resto
    cuerpo = {"brand": marca, "name": nombre}
    if marca == "Apple":
        cuerpo["connector"] = _conector_iphone(nombre)
    if item["subcategoria"] == "Teléfonos básicos":
        cuerpo["os"] = None  # no es Android
    return cuerpo


assert modelo_celular({"marca": "Samsung", "producto": "Samsung Galaxy A07", "subcategoria": "Smartphones"}) == \
    {"brand": "Samsung", "name": "Galaxy A07"}
assert modelo_celular({"marca": "Apple", "producto": "iPhone 13 CPO", "subcategoria": "Smartphones"})["name"] == "iPhone 13"
assert modelo_celular({"marca": "Apple", "producto": "iPhone 14 Plus CPO", "subcategoria": "Smartphones"})["connector"] == "lightning"
assert modelo_celular({"marca": "Nokia", "producto": "Nokia 110", "subcategoria": "Teléfonos básicos"}) == \
    {"brand": "Nokia", "name": "Nokia 110", "os": None}
assert modelo_celular({"marca": "Xiaomi", "producto": "Xiaomi 17 Ultra", "subcategoria": "Smartphones"})["name"] == "Xiaomi 17 Ultra"
