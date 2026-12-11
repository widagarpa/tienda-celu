"""Correcciones puntuales.

OVR: nombre exacto en la lista -> (producto, variante o None, avisos).
DECIDIDO: lo que decidió el usuario fila por fila (marca, categoría, filas que no se cargan, avisos resueltos).
"""

OVR = {
    "ANTENA STARLINK MINI": ("Antena Starlink Mini", None, []),
    "DRONE DJI FLY MORE COMBO": ("Dron DJI (Fly More Combo)", None, ["¿Qué modelo de DJI? (Mini, Air, Avata…)"]),
    "FLY GO PAD TECLADO + MOSUE": ("Tablet Fly Go Pad", "Incluye teclado y mouse", []),
    "FLY GO PAD TECLADO ++ MOUSE": ("Tablet Fly Go Pad", "Incluye teclado y mouse", []),
    "FLY GO PAD GAMER 4G": ("Tablet Fly Go Pad Gamer 4G", None, []),
    "TAB S10 FE + 13” 12/128": ("Samsung Galaxy Tab S10 FE+", '13" · 12 GB + 128 GB', []),
    "TAB A11 8/128GB": ("Samsung Galaxy Tab A11", None, []),
    "TAB A11 PLUS 6/128GB": ("Samsung Galaxy Tab A11+", None, []),
    "TAB X PAD 30E 4G": ("Infinix XPAD 30E", "4G", []),  # Infinix (página oficial), 2026-11-25
    "XIAOMI PAD 9.7 4/128GB": ("Xiaomi Pad 9.7", None, []),
    "XAIOMI PAD 2 4/128GB": ("Xiaomi Pad 2", None, []),
    "XIAOMI PAD 2 8/256GB": ("Xiaomi Pad 2", None, []),
    "TECNO MEGA PAD 4/256GB": ("Tecno MegaPad 10", None, []),  # la de 4 GB + 256 GB (tecno-mobile.com), 2026-12-01
    "LENOVO TAB PLUS 8/256 ESTUCHE": ("Lenovo Tab Plus", '11" · 8 GB + 256 GB · Incluye estuche', []),
    "HUAWEI MATE PAD SE 6/128GB": ("Huawei MatePad SE", None, []),
    "BOSÉ S1 PRO PLUS": ("Bose S1 Pro+", None, []),
    "BOSE SOUND LINK FLEX": ("Bose SoundLink Flex", None, []),
    "JBL PARTY BOX ON THE GO ESSENTIAL": ("JBL PartyBox On-The-Go Essential", None, []),
    "ALEXA KIDS": ("Amazon Echo Kids (Alexa)", None, []),
    "ALEXA ECHO DOT": ("Amazon Echo Dot (Alexa)", None, []),
    "ALEXA ECHO DOT MAX": ("Amazon Echo Dot Max (Alexa)", None, []),
    "ALEXA SHOW 5": ("Amazon Echo Show 5 (Alexa)", None, []),
    "ALEXA SHOW 8": ("Amazon Echo Show 8 (Alexa)", None, []),
    "LENOVO CORE I 3 8/512GB 14”": ("Portátil Lenovo Core i3", None, []),
    "HP CORE I3 8/512GB 15”": ("Portátil HP Core i3", None, []),
    "HP CORE I3 8/512GB 14”": ("Portátil HP Core i3", None, []),
    "COMPUMAX CORE I3 16/512GB": ("Portátil Compumax Core i3", None, []),
    "XBOS SERIE S 512GB": ("Consola Xbox Series S", None, []),
    "XBOX SERIE S 1TB": ("Consola Xbox Series S", None, []),
    "NINTENDO SWITCH 2": ("Consola Nintendo Switch 2", None, []),
    # Relojes inteligentes itel Smart Watch Fit (página oficial de itel), 2026-11-25.
    "FIT O23 PLUS": ("Reloj Itel Fit O23 Plus", None, []),
    "FIT 020 PLUS": ("Reloj Itel Fit 020 Plus", None, []),
    "A100 C 128": ("Itel A100C", None, []),
    "A100CS 128": ("Itel A100CS", None, []),
    "A100 CS 64GB": ("Itel A100CS", None, []),
    "AUDÍFONOS": ("Audífonos Honor", None, ["¿Qué modelo?"]),
    "RELOJ WATCH 2i": ("Honor Watch 2i", None, []),
    "X6E 256GB": ("Honor X6e", None, []),
    "X7D 8/255GB": ("Honor X7d", None, []),
    "PLAY 20A 4/64": ("Honor Play 20a", None, []),
    "X9D 5G 8/256GB": ("Honor X9d 5G", None, []),
    "X9D 5G 8/512GB": ("Honor X9d 5G", None, []),
    "EDGE 50 FUSION 8/256GB": ("Motorola Edge 50 Fusion", None, []),
    "EDGE 50 FUSION 12/512GB": ("Motorola Edge 50 Fusion", None, []),
    "MOTO EDGE 60 FUSION 4/128GB": ("Motorola Edge 60 Fusion", None, []),
    "G77 8/256GB + BALÓN FIFA": ("Motorola Moto G77", "8 GB + 256 GB · Incluye balón FIFA", []),
    "RELOJ TECNO": ("Reloj Tecno", None, ["¿Qué modelo?"]),
    "CAMÓN 50 PRO 5G 8/256GB": ("Tecno Camon 50 Pro 5G", None, []),
    "GO3 4/64GB": ("Tecno Spark Go 3", None, []),
    "A02S 32GB": ("Samsung Galaxy A02s", None, []),
    # "Cargador" = cabeza + cable; "cabeza" o "adaptador" = solo la cabeza (usuario, 2026-11-25).
    # Un producto por potencia, con las dos variantes.
    "CABEZA ORIGINAL 25W": ("Cargador Samsung 25W", "Solo la cabeza, sin cable", []),
    "CARGADOR ORIGINAL 25W": ("Cargador Samsung 25W", "Cabeza + cable USB-C", []),
    "ADAPTADOR 45W": ("Cargador Samsung 45W", "Solo la cabeza, sin cable", []),
    "CARGADOR ORIGINAL 45W": ("Cargador Samsung 45W", "Cabeza + cable USB-C", []),
    "CABLE C A C": ("Cable Samsung USB-C a USB-C", None, []),
    "POWER BANK 10.000mhp 165W": ("Power bank Xiaomi 10.000 mAh 165W", None, []),
    "NOTE 14 PRO PLUS 8/256GB": ("Xiaomi Redmi Note 14 Pro+", None, []),
    "NOTE 15 PRO PLUS 5G 8/256GB": ("Xiaomi Redmi Note 15 Pro+ 5G", None, []),
    "NOTE 15 PRO PLUS 5G 12/512GB": ("Xiaomi Redmi Note 15 Pro+ 5G", None, []),
    "PARLANTE MI GOOGLE": ("Parlante Xiaomi Mi (Google)", None, []),
    "PARLANTE MI GOOGLE 2": ("Parlante Xiaomi Mi 2 (Google)", None, []),
    "PARLANTE 30W": ("Parlante Xiaomi 30W", None, []),
    "MAGIC KEYBOARD 11”": ('Apple Magic Keyboard 11"', None, []),
    "IPAD PRO M5 11": ('iPad Pro 11" (M5)', "256 GB", []),  # usuario, 2026-11-25
    "IPAD AIR M4 11 128GB": ('iPad Air 11" (M4)', None, []),
    "IPAD 11 A16 128GB": ('iPad 11" (A16)', None, []),
    "IPAD 11 A16 256GB": ('iPad 11" (A16)', None, []),
    "PENCIL USB C": ("Apple Pencil (USB-C)", None, []),
    "PENCIL PRO": ("Apple Pencil Pro", None, []),
    "ADAPTADOR 20W": ("Cargador Apple 20W USB-C", None, []),
    "ADAPTADOR USB - HDMI": ("Adaptador Apple USB-C a HDMI", None, []),
    "CABEZA ORIGINAL APPLE": ("Cargador Apple original (cabeza)", "Sin caja", []),
    "CABEZA 40w": ("Cargador Apple 40W (cabeza)", None, []),
    "AUDÍFONOS CABLE TIPO C": ("Apple EarPods USB-C", None, []),
    "CABLE TC - Lightning": ("Cable Apple USB-C a Lightning", "1 m", []),
    "CABLE TC - Lightning 2M": ("Cable Apple USB-C a Lightning", "2 m", []),
    "CABLE TC - TC": ("Cable Apple USB-C a USB-C", None, []),
    "CARGADOR MacBook 140W": ("Cargador Apple 140W para MacBook", None, []),
    "AIRPOS 4 ANC": ("AirPods 4 con cancelación de ruido", None, []),
    # Decidido con el usuario el 2026-11-25: la "A" de la lista es "activado"; el 18 Pro de 512 GB es eSIM.
    "iPhone 14 PLUS E SIM CPO": ("iPhone 14 Plus", "128 GB · eSIM", []),
    "iPhone 15 128GB FISICA A": ("iPhone 15", "128 GB · SIM física · Activado", []),
    "iPhone 16 128GB FÍSICA A": ("iPhone 16", "128 GB · SIM física · Activado", []),
    "iPhone 17 256FÍSICA (SIN ACTIVAR)": ("iPhone 17", "256 GB · SIM física · Sin activar", []),
    "iPhone 17 256GB FISICA": ("iPhone 17", "256 GB · SIM física · Activado", []),
    "iPhone 18 PRO 256 FÍSICA": ("iPhone 18 Pro", "256 GB · SIM física", []),
    "iPhone 18 PRO 512GB": ("iPhone 18 Pro", "512 GB · eSIM", []),
    "iPhone 18 PRO MAX 256 BORGOÑA, AZUL Y BLACO": ("iPhone 18 Pro Max", "256 GB · Borgoña, azul o blanco", []),
    "DÚOS 512GB": ("iPhone Duo", "512 GB", []),  # el plegable de Apple (apple.com/la/iphone-duo), 2026-11-25
    "AIRPODS 3": ("AirPods 3", "Caja abierta", []),  # open box: sale como nuevo (usuario, 2026-11-25)
    "iPhone 16E 128GB": ("iPhone 16e", None, []),
}

# Una fila de la lista que se publica como dos productos: no se sabe cuál de los dos es y el usuario pidió
# "publica ambos" (2026-11-25). Nombre exacto en la lista -> [producto de la fila, producto de la copia]. La copia
# lleva la fila con una letra ("91b") y el mismo precio de la lista.
AMBOS = {
    # 2026-12-02: el usuario dejó uno solo de cada uno (el Neo 5 Pro y el Pova 6 Pro 5G salen de la tienda).
    "NUBIA NEO 05 256GB + ACCESORIOS": ["ZTE Nubia Neo 5 5G"],
    "POVA 6 5G 8/256GB": ["Tecno Pova 6 Neo"],
}

# Decisiones fila por fila (2026-11-25, ver DECISIONES.md). Clave: nombre exacto en la lista, o el número de fila
# cuando el nombre se repite. Campos opcionales:
#   marca, categoria, subcategoria, precioLista -> reemplazan lo calculado
#   omitir   -> motivo para no cargar la fila (queda en el Excel)
#   resuelve -> avisos de "Revisar" que ya se decidieron (por el comienzo del texto)
#   nota     -> se agrega a "Notas"
DECIDIDO = {
    "TAB X PAD 30E 4G": {"marca": "Infinix"},
    "FIT O23 PLUS": {"categoria": "relojes", "subcategoria": "Smartwatch"},
    "FIT 020 PLUS": {"categoria": "relojes", "subcategoria": "Smartwatch"},
    "AIRPODS 3": {"resuelve": ["Open box"], "nota": "Open box: sale como nuevo, con \"Caja abierta\" en la variante"},
    "iPhone 18 PRO 256 FÍSICA": {"resuelve": ["Precio raro"], "nota": "El de 512 GB es eSIM: por eso cuesta menos"},
    "iPhone 18 PRO 512GB": {"resuelve": ["Precio raro"], "nota": "Es eSIM: por eso cuesta menos que el de 256 GB con SIM física"},
    "iPhone 16 PRO MAX 256 CPO": {"omitir": "a igual precio se publica solo el de 512 GB", "resuelve": ["Precio raro"]},
    "iPhone 16 PRO MAX 512GB CPO": {"resuelve": ["Precio raro"]},
    59: {"omitir": "repetido de la fila 56, con el mismo precio", "resuelve": ["Repetido"]},  # ALCATEL 1
    # Sin precio en la lista: el usuario escogió el precio de venta (2026-12-01); la lista se deja en venta - ganancia.
    "A07 4/64GB": {"precioLista": 390_000, "nota": "Precio de lista estimado (la lista no lo trae): venta $465.000, "
                   "decidida por el usuario el 2026-12-01. Samsung Colombia ya no lo vende"},
    "iPhone 18 PRO MAX 256 BORGOÑA, AZUL Y BLACO": {
        "precioLista": 5_999_000, "nota": "Precio de lista estimado (la lista no lo trae): venta $6.199.000, el precio "
        "sugerido en Colombia, decidida por el usuario el 2026-12-01"},
    # Precio de costo que dio el usuario el 2026-12-02 (la lista decía $2.500.000).
    "iPhone 15 PRO 256GB CPO": {"precioLista": 3_450_000, "nota": "Precio de lista corregido por el usuario el 2026-12-02"},
}
