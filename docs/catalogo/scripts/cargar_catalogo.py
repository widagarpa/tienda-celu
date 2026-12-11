"""Carga el catálogo propuesto en la tienda por la API del panel (BIZ-02).

Uso, desde la raíz del repo:
  python -I docs/catalogo/scripts/cargar_catalogo.py                 # simula contra http://localhost:4000
  python -I docs/catalogo/scripts/cargar_catalogo.py --cargar        # carga de verdad en local
  python -I docs/catalogo/scripts/cargar_catalogo.py --api https://LA-API --produccion          # simula en producción
  python -I docs/catalogo/scripts/cargar_catalogo.py --api https://LA-API --produccion --cargar
  ... --actualizar   # además pone al día los productos que ya existen (datos, precios y variantes nuevas)

- Qué carga: las filas con "Sí" en "¿Primera carga?" del Excel (reglas.py), agrupadas por producto, con el precio
  de venta del JSON, 5 unidades, la garantía por condición y el CPO como usado A con 100 % de batería.
- Cada celular queda ligado a su modelo ("¿Cuál es tu celular?"): si el modelo no existe, lo crea (marca y nombre; el
  conector solo en los iPhone). Un celular que ya tiene modelo (puesto en el panel) no se toca.
- Con --actualizar, en los productos que ya existen cambia nombre, categoría, marca, calidad, conector, garantía,
  precio y condición de las variantes, y crea las variantes que falten. Nunca toca el stock ni borra nada: las
  variantes que sobran solo las avisa. Las fotos solo con --fotos, y solo si la que está la puso este script.
- Credenciales: variables de entorno TIENDA_ADMIN_EMAIL y TIENDA_ADMIN_PASSWORD; en producción, si faltan, el script
  las pide (la clave sin mostrarla). En local, si faltan, usa el usuario de desarrollo que documenta
  apps/api/README.md (solo sirve en localhost). Nunca van en el código ni en el chat.
- Fotos: sube cada archivo de docs/catalogo/fotos/ por la API (Cloudinary) una sola vez y guarda el link en
  docs/catalogo/cargas/fotos-subidas.json, por API.
- No repite: si ya hay un producto con el mismo slug, no lo crea otra vez. Se puede correr varias veces.
- Cada corrida deja su registro en docs/catalogo/cargas/ (no va a git).
"""
import argparse
import datetime as dt
import getpass
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import Counter, OrderedDict

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from reglas import (  # noqa: E402
    CATEGORIAS_014, CATEGORIAS_TIENDA, CONECTOR, FOTO_LISTA, STOCK_INICIAL, SUBCATEGORIA, calidad, condicion, etiqueta,
    foto_por_producto, garantia, modelo_celular, motivos_sin_carga,
)

CATALOGO = os.path.normpath(os.path.join(AQUI, ".."))  # docs/catalogo
RAIZ = os.path.normpath(os.path.join(CATALOGO, "..", ".."))
CARGAS = os.path.join(CATALOGO, "cargas")
CACHE_FOTOS = os.path.join(CARGAS, "fotos-subidas.json")
LOCALES = {"localhost", "127.0.0.1", "::1"}
TIPOS = {".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}


def slug(s):
    """Igual que el manifiesto de fotos: "Galaxy Tab S10 FE+" -> "galaxy-tab-s10-fe-plus"."""
    s = s.replace("+", " plus ")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def pesos(n):
    return "$ " + f"{n:,}".replace(",", ".")


def mensaje(resp):
    if isinstance(resp, dict) and isinstance(resp.get("error"), dict):
        e = resp["error"]
        return f"{e.get('message')} {json.dumps(e.get('details'), ensure_ascii=False) if e.get('details') else ''}".strip()
    return json.dumps(resp, ensure_ascii=False)[:400]


class Api:
    def __init__(self, base, pausa):
        self.base, self.pausa, self.token = base.rstrip("/"), pausa, None

    def pedir(self, metodo, ruta, json_cuerpo=None, datos=None, tipo=None, consulta=None, intentos=6):
        url = self.base + ruta + ("?" + urllib.parse.urlencode(consulta) if consulta else "")
        headers = {"Accept": "application/json", "User-Agent": "tienda-celu-catalogo/1.0"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        if json_cuerpo is not None:
            datos, tipo = json.dumps(json_cuerpo, ensure_ascii=False).encode("utf-8"), "application/json"
        if tipo:
            headers["Content-Type"] = tipo
        for intento in range(intentos):
            req = urllib.request.Request(url, data=datos, method=metodo, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=90) as r:
                    texto = r.read().decode("utf-8")
                    return r.status, (json.loads(texto) if texto else None)
            except urllib.error.HTTPError as e:
                texto = e.read().decode("utf-8", "replace")
                if e.code == 429 and intento < intentos - 1:
                    espera = int(e.headers.get("Retry-After") or 30)
                    print(f"    … la API pide esperar {espera} s (límite de pedidos por minuto)")
                    time.sleep(espera)
                    continue
                try:
                    return e.code, json.loads(texto)
                except ValueError:
                    return e.code, {"raw": texto[:400]}
            except urllib.error.URLError as e:
                sys.exit(f"No hay conexión con {self.base}: {e.reason}")
            finally:
                if self.pausa:
                    time.sleep(self.pausa)
        return 429, {"error": {"message": "La API siguió pidiendo esperar"}}

    def subir_foto(self, ruta_archivo):
        nombre = os.path.basename(ruta_archivo)
        tipo = TIPOS[os.path.splitext(nombre)[1].lower()]
        limite = "----tiendacelu" + uuid.uuid4().hex
        contenido = open(ruta_archivo, "rb").read()
        cuerpo = b"".join([
            f"--{limite}\r\n".encode(),
            f'Content-Disposition: form-data; name="file"; filename="{nombre}"\r\n'.encode(),
            f"Content-Type: {tipo}\r\n\r\n".encode(),
            contenido, b"\r\n", f"--{limite}--\r\n".encode(),
        ])
        return self.pedir("POST", "/v1/admin/uploads/product-image", datos=cuerpo,
                          tipo=f"multipart/form-data; boundary={limite}")


def credenciales(base):
    email, clave = os.environ.get("TIENDA_ADMIN_EMAIL"), os.environ.get("TIENDA_ADMIN_PASSWORD")
    if email and clave:
        return email, clave
    if urllib.parse.urlparse(base).hostname not in LOCALES:
        if not sys.stdin.isatty():
            sys.exit("Faltan las variables de entorno TIENDA_ADMIN_EMAIL y TIENDA_ADMIN_PASSWORD.")
        # Se piden aquí para que la clave no quede en el historial de la terminal.
        email = email or input("Correo del panel: ").strip()
        clave = clave or getpass.getpass("Clave del panel (no se ve al escribirla): ")
        return email, clave
    texto = open(os.path.join(RAIZ, "apps", "api", "README.md"), encoding="utf-8").read()
    m = re.search(r"Panel admin en desarrollo: `([^`]+)` / `([^`]+)`", texto)
    if not m:
        sys.exit("No encontré el usuario de desarrollo en apps/api/README.md: usa TIENDA_ADMIN_EMAIL y TIENDA_ADMIN_PASSWORD.")
    return m.group(1), m.group(2)


def armar_productos(catalogo, fotos, con_014=False):
    """Productos a crear (cuerpo para la API, sin links de fotos todavía) a partir de las filas cargables.

    con_014: la API ya tiene el contrato 0.14.0 (categorías nuevas y subcategoría).
    """
    categorias = CATEGORIAS_TIENDA | CATEGORIAS_014 if con_014 else CATEGORIAS_TIENDA
    items = catalogo["items"]
    foto_de_fila = {f: p for p in fotos["productos"] for f in p["filas"]}
    foto_prod = foto_por_producto(items, foto_de_fila)
    nombres = {it["producto"] for it in items}
    faltan = sorted(set(CONECTOR) - nombres)
    if faltan:
        sys.exit(f"reglas.CONECTOR nombra productos que no están en el catálogo: {faltan}")

    por_producto = OrderedDict()
    for it in items:
        por_producto.setdefault((it["categoria"], it["producto"]), []).append(it)

    productos = []
    for (categoria, nombre), filas in por_producto.items():
        cargables = [it for it in filas if not motivos_sin_carga(it, foto_prod[(categoria, nombre)], categorias)]
        if not cargables:
            continue
        s = slug(nombre)
        listas = []  # entradas de fotos.json con foto lista, sin repetir
        for it in filas:
            e = foto_de_fila[it["fila"]]
            if e["estado"] in FOTO_LISTA and e["slug"] not in [x["slug"] for x in listas]:
                listas.append(e)
        principal = next((e for e in listas if e["slug"] == s), listas[0])
        variantes = []
        for it in cargables:
            e = foto_de_fila[it["fila"]]
            v = {"label": etiqueta(it), "priceCop": it["precioVenta"], "stock": STOCK_INICIAL, "condition": condicion(it)}
            if e["estado"] in FOTO_LISTA and e["slug"] != principal["slug"]:
                v["_foto"] = e["archivo"]  # foto propia de la variante
            variantes.append(v)
        etiquetas = Counter(v["label"] for v in variantes)
        repetidas = [k for k, n in etiquetas.items() if n > 1]
        if repetidas:
            sys.exit(f"{nombre}: variantes con el mismo texto {repetidas} (filas {[it['fila'] for it in cargables]})")
        if any(not isinstance(v["priceCop"], int) or v["priceCop"] <= 0 for v in variantes):
            sys.exit(f"{nombre}: hay una variante sin precio de venta")
        cuerpo = {
            "slug": s, "name": nombre, "category": categoria, "brand": cargables[0]["marca"],
            "quality": calidad(categoria), "warrantyMonths": garantia(cargables),
            "images": [{"_foto": principal["archivo"], "alt": nombre}], "variants": variantes,
        }
        if CONECTOR.get(nombre):
            cuerpo["connector"] = CONECTOR[nombre]
        if categoria == "celulares":
            cuerpo["_modelo"] = modelo_celular(cargables[0])
        if con_014:
            clave = SUBCATEGORIA.get((categoria, cargables[0]["subcategoria"]))
            if not clave:
                sys.exit(f"{nombre}: la subcategoría {cargables[0]['subcategoria']!r} no tiene clave en reglas.SUBCATEGORIA")
            cuerpo["subcategory"] = clave
        productos.append({"cuerpo": cuerpo, "filas": [it["fila"] for it in cargables]})
    slugs = Counter(p["cuerpo"]["slug"] for p in productos)
    if any(n > 1 for n in slugs.values()):
        sys.exit(f"Dos productos con el mismo slug: {[s for s, n in slugs.items() if n > 1]}")
    return productos


def fotos_del(producto):
    rutas = [img["_foto"] for img in producto["cuerpo"]["images"]]
    rutas += [v["_foto"] for v in producto["cuerpo"]["variants"] if v.get("_foto")]
    return rutas


def sha256(ruta):
    return hashlib.sha256(open(ruta, "rb").read()).hexdigest()


CAMPOS_PRODUCTO = ("name", "category", "brand", "quality", "connector", "warrantyMonths")


def diferencias(actual, c, campos_producto=CAMPOS_PRODUCTO):
    """Qué cambiar en un producto que ya existe para que quede como el catálogo (sin tocar stock ni fotos)."""
    campos = {k: c.get(k) for k in campos_producto if (actual.get(k) or None) != (c.get(k) or None)
              and (k != "phoneModelId" or (k in c and not actual.get(k)))}  # el modelo puesto en el panel no se toca
    activas = {v["label"]: v for v in actual["variants"] if v.get("isActive", True)}
    cambiar, crear = [], []
    for v in c["variants"]:
        a = activas.get(v["label"])
        if a is None:
            crear.append(v)
            continue
        cambio = {k: v[k] for k in ("priceCop", "condition") if a.get(k) != v[k]}
        if cambio:
            cambiar.append({"id": a["id"], "label": v["label"], "cambio": cambio})
    etiquetas = {v["label"] for v in c["variants"]}
    sobran = [label for label in activas if label not in etiquetas]
    return campos, cambiar, crear, sobran


def main():
    ap = argparse.ArgumentParser(description="Carga el catálogo propuesto en la tienda (BIZ-02).")
    ap.add_argument("--api", default=os.environ.get("TIENDA_API", "http://localhost:4000"), help="URL de la API")
    ap.add_argument("--cargar", action="store_true", help="carga de verdad (sin esto solo simula)")
    ap.add_argument("--produccion", action="store_true", help="confirma que la API no es la local")
    ap.add_argument("--actualizar", action="store_true",
                    help="también pone al día los productos que ya existen (no toca stock ni fotos, no borra nada)")
    ap.add_argument("--fotos", action="store_true",
                    help="con --actualizar, también cambia la foto principal si la del catálogo cambió; solo si la "
                         "que está la puso este script (nunca una subida a mano en el panel)")
    ap.add_argument("--solo", type=int, help="carga solo los primeros N productos nuevos (para probar)")
    ap.add_argument("--producto", action="append", default=[], help="slug de un producto (se puede repetir)")
    args = ap.parse_args()

    base = args.api.rstrip("/")
    host = urllib.parse.urlparse(base).hostname
    local = host in LOCALES
    if not local and not args.produccion:
        sys.exit(f"{base} no es la API local: agrega --produccion para confirmar que es la tienda de verdad.")

    catalogo = json.load(open(os.path.join(CATALOGO, "catalogo-propuesto.json"), encoding="utf-8"))
    fotos = json.load(open(os.path.join(CATALOGO, "fotos.json"), encoding="utf-8"))

    api = Api(base, pausa=0 if local else 0.25)
    st, r = api.pedir("GET", "/health")
    if st != 200:
        sys.exit(f"La API de {base} no responde bien ({st}): {mensaje(r)}")
    email, clave = credenciales(base)
    st, r = api.pedir("POST", "/v1/admin/auth/login", {"email": email, "password": clave})
    if st != 200:
        sys.exit(f"No pude entrar al panel ({st}): {mensaje(r)}")
    api.token = r["token"]
    if r["user"]["role"] != "admin":
        sys.exit("El usuario no es admin: solo un admin crea productos.")
    print("Entré al panel. Reviso lo que ya está en la tienda…", flush=True)

    # ¿La API ya tiene el contrato 0.14.0? Con 0.13.0, pedir una categoría nueva responde 400.
    st, _ = api.pedir("GET", "/v1/products", consulta={"category": "tablets", "pageSize": 1})
    con_014 = st == 200
    campos_producto = CAMPOS_PRODUCTO + (("subcategory",) if con_014 else ()) + ("phoneModelId",)
    productos = armar_productos(catalogo, fotos, con_014)
    if args.producto:
        productos = [p for p in productos if p["cuerpo"]["slug"] in set(args.producto)]

    existentes = {}
    pagina = 1
    while True:
        st, r = api.pedir("GET", "/v1/admin/products", consulta={"page": pagina, "pageSize": 60})
        if st != 200:
            sys.exit(f"No pude listar los productos ({st}): {mensaje(r)}")
        existentes.update({p["slug"]: p["id"] for p in r["items"]})
        if pagina * r["pageSize"] >= r["total"]:
            break
        pagina += 1

    # Modelo de cada celular: el que ya existe, o uno por crear (se marca "nuevo:<clave>" hasta crearlo).
    st, r = api.pedir("GET", "/v1/phone-models")
    if st != 200:
        sys.exit(f"No pude listar los modelos de celular ({st}): {mensaje(r)}")
    modelos = {slug(f"{m['brand']} {m['name']}"): m["id"] for m in r["items"]}
    modelos_nuevos = {}
    for p in productos:
        m = p["cuerpo"].pop("_modelo", None)
        if m:
            k = slug(f"{m['brand']} {m['name']}")
            if k not in modelos:
                modelos_nuevos[k] = m
            p["cuerpo"]["phoneModelId"] = modelos.get(k, f"nuevo:{k}")

    nuevos = [p for p in productos if p["cuerpo"]["slug"] not in existentes]
    ya = [p for p in productos if p["cuerpo"]["slug"] in existentes]
    if args.solo is not None:
        nuevos = nuevos[: args.solo]

    cache_todo = json.load(open(CACHE_FOTOS, encoding="utf-8")) if os.path.exists(CACHE_FOTOS) else {}
    cache = cache_todo.setdefault(base, {})
    # Links que subió este script a esta API (los de ahora y los anteriores): solo esas fotos se pueden cambiar.
    del_script = {e["url"] for e in cache.values()} | {u for e in cache.values() for u in e.get("anteriores", [])}

    # Con --actualizar: qué hay que cambiar en los que ya existen.
    al_dia, cambios = 0, []
    if args.actualizar:
        if ya:
            print(f"Reviso uno por uno los {len(ya)} productos que ya están"
                  f"{'' if local else ' (tarda 1 o 2 minutos)'}…", flush=True)
        for i, p in enumerate(ya, start=1):
            if i % 25 == 0:
                print(f"  {i} de {len(ya)}", flush=True)
            c = p["cuerpo"]
            st, actual = api.pedir("GET", f"/v1/admin/products/{existentes[c['slug']]}")
            if st != 200:
                sys.exit(f"No pude leer {c['slug']} ({st}): {mensaje(actual)}")
            campos, cambiar, crear, sobran = diferencias(actual, c, campos_producto)
            foto, foto_propia = None, False
            if args.fotos:
                f = c["images"][0]["_foto"]
                hoy = actual["images"][0]["url"] if actual.get("images") else None
                igual = f in cache and cache[f]["sha256"] == sha256(os.path.join(RAIZ, f)) and cache[f]["url"] == hoy
                if not igual:
                    if hoy is None or hoy in del_script:
                        foto = f
                    else:
                        foto_propia = True
            if campos or cambiar or crear or sobran or foto or foto_propia:
                cambios.append({"p": p, "id": actual["id"], "campos": campos, "cambiar": cambiar, "crear": crear,
                                "sobran": sobran, "foto": foto, "foto_propia": foto_propia,
                                "imagenes": actual.get("images", [])})
            else:
                al_dia += 1

    necesarias = [f for p in nuevos for f in fotos_del(p)]
    necesarias += [v["_foto"] for ch in cambios for v in ch["crear"] if v.get("_foto")]
    necesarias += [ch["foto"] for ch in cambios if ch["foto"]]
    por_subir = sorted({f for f in necesarias if f not in cache or cache[f]["sha256"] != sha256(os.path.join(RAIZ, f))})

    variantes = sum(len(p["cuerpo"]["variants"]) for p in nuevos)
    print(f"API: {base} ({'local' if local else 'PRODUCCIÓN'})  ·  {'CARGA' if args.cargar else 'SIMULACIÓN'}  ·  "
          f"{'contrato 0.14.0: con categorías nuevas y subcategoría' if con_014 else 'contrato 0.13.0'}")
    print(f"Productos del catálogo que entran: {len(productos)} ({sum(len(p['filas']) for p in productos)} filas)")
    if args.actualizar:
        print(f"Ya existen: {len(ya)} ({al_dia} al día, {len(cambios)} por poner al día)")
        resumen = Counter(k for ch in cambios for k in ch["campos"])
        if resumen:
            print("  Datos del producto que cambian:", dict(resumen))
        print(f"  Variantes con otro precio o condición: {sum(len(ch['cambiar']) for ch in cambios)}  ·  "
              f"variantes nuevas: {sum(len(ch['crear']) for ch in cambios)}")
        for ch in cambios:
            s = ch["p"]["cuerpo"]["slug"]
            for v in ch["cambiar"]:
                print(f"  ~ {s} · {v['label']}: {v['cambio']}")
            for v in ch["crear"]:
                print(f"  + {s} · variante nueva '{v['label']}' · {pesos(v['priceCop'])}")
            if ch["sobran"]:
                print(f"  ! {s}: tiene variantes que ya no están en el catálogo (no se tocan): {ch['sobran']}")
            if ch["foto"]:
                print(f"  ▣ {s}: foto nueva ({os.path.basename(ch['foto'])})")
            if ch["foto_propia"]:
                print(f"  ! {s}: su foto no la puso este script (alguien la cambió en el panel): no se toca")
    else:
        muestra = ", ".join(p["cuerpo"]["slug"] for p in ya[:8]) + (", …" if len(ya) > 8 else "")
        print(f"Ya existen (se saltan; --actualizar los pone al día): {len(ya)}" + (f": {muestra}" if ya else ""))
    print(f"Modelos de celular por crear: {len(modelos_nuevos)} (ya hay {len(modelos)})"
          + (": " + ", ".join(f"{m['brand']} {m['name']}" for m in modelos_nuevos.values()) if modelos_nuevos else ""))
    print(f"Por crear: {len(nuevos)} productos, {variantes} variantes, {STOCK_INICIAL} unidades cada una")
    print(f"Fotos por subir: {len(por_subir)} (ya subidas a esta API: {len(cache)})")
    if nuevos:
        print("Por categoría:", dict(Counter(p["cuerpo"]["category"] for p in nuevos)))
    for p in nuevos:
        c = p["cuerpo"]
        precios = [v["priceCop"] for v in c["variants"]]
        rango = pesos(min(precios)) + (f" a {pesos(max(precios))}" if max(precios) != min(precios) else "")
        print(f"  + {c['slug']} · {c['name']} · {len(c['variants'])} var. · {rango} · garantía {c['warrantyMonths']} meses")

    if not args.cargar:
        print("\nSimulación: no se subió, ni se creó, ni se cambió nada. Para hacerlo de verdad, corre este comando "
              "completo (es el mismo, con --cargar al final):\n")
        print("python -I docs/catalogo/scripts/cargar_catalogo.py " + " ".join(sys.argv[1:] + ["--cargar"]))
        return
    if not nuevos and not cambios and not modelos_nuevos:
        print("\nNo hay nada que hacer.")
        return

    if por_subir:
        st, r = api.pedir("GET", "/v1/admin/uploads/status", consulta={"check": "true"})
        if st != 200 or not r.get("productImages") or r.get("verified") is False:
            sys.exit(f"La API no puede subir fotos a Cloudinary: {mensaje(r)}")
    if not local:
        resp = input(f"\nVas a crear {len(modelos_nuevos)} modelos de celular y {len(nuevos)} productos, y poner al día "
                     f"{len(cambios)} en {base}.\n"
                     f"Escribe CARGAR aquí mismo y presiona Enter para seguir (cualquier otra cosa cancela): ")
        if resp.strip() != "CARGAR":
            sys.exit("Cancelado: no se subió, ni se creó, ni se cambió nada.")

    os.makedirs(CARGAS, exist_ok=True)
    marca = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    registro = {"api": base, "fecha": marca, "modelos": [], "creados": [], "actualizados": [],
                "existian": [p["cuerpo"]["slug"] for p in ya], "errores": []}
    ruta_registro = os.path.join(CARGAS, f"{marca}-{host.replace(':', '_')}.json")

    def guardar():
        json.dump(cache_todo, open(CACHE_FOTOS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        json.dump(registro, open(ruta_registro, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    def url_de(f):
        """Link de la foto en Cloudinary; la sube por la API si todavía no está."""
        ruta = os.path.join(RAIZ, f)
        h = sha256(ruta)
        if f in cache and cache[f]["sha256"] == h:
            return cache[f]["url"]
        st, r = api.subir_foto(ruta)
        if st not in (200, 201):
            raise RuntimeError(f"subir {f} ({st}): {mensaje(r)}")
        # Si el archivo cambió, el link viejo se guarda: sigue siendo "del script" para --fotos.
        anteriores = (cache[f].get("anteriores", []) + [cache[f]["url"]]) if f in cache else []
        cache[f] = {"sha256": h, "url": r["url"], "subida": marca, **({"anteriores": anteriores} if anteriores else {})}
        return r["url"]

    def variante_api(c, v):
        cuerpo_v = {k: val for k, val in v.items() if k != "_foto"}
        if v.get("_foto"):
            cuerpo_v["images"] = [{"url": url_de(v["_foto"]), "alt": f"{c['name']} · {v['label']}"}]
        return cuerpo_v

    def error(slug_p, paso, st, r):
        registro["errores"].append({"slug": slug_p, "paso": paso, "status": st, "mensaje": mensaje(r)})
        print(f"    ✗ {paso} ({st}): {mensaje(r)}")

    creados_m = {}
    for k, m in modelos_nuevos.items():
        # Con el slug del script: la API lo saca del nombre y pierde el "+" ("Pro+" chocaba con "Pro", 2026-12-11).
        st, r = api.pedir("POST", "/v1/admin/phone-models", {**m, "slug": slug(m["name"])})
        if st in (200, 201):
            creados_m[f"nuevo:{k}"] = r["id"]
            registro["modelos"].append({"slug": r["slug"], "id": r["id"], "nombre": f"{m['brand']} {m['name']}"})
            print(f"[modelo] {m['brand']} {m['name']} ✓")
        else:
            error(k, "crear modelo", st, r)
    guardar()
    # Pone el id de verdad; si el modelo no se pudo crear, el celular se carga sin modelo.
    for d in [p["cuerpo"] for p in nuevos] + [ch["campos"] for ch in cambios]:
        if str(d.get("phoneModelId", "")).startswith("nuevo:"):
            if d["phoneModelId"] in creados_m:
                d["phoneModelId"] = creados_m[d["phoneModelId"]]
            else:
                del d["phoneModelId"]

    for i, p in enumerate(nuevos, start=1):
        c = p["cuerpo"]
        print(f"[{i}/{len(nuevos)}] {c['name']}")
        try:
            cuerpo = {k: val for k, val in c.items() if k not in ("images", "variants")}
            cuerpo["images"] = [{"url": url_de(img["_foto"]), "alt": img["alt"]} for img in c["images"]]
            cuerpo["variants"] = [variante_api(c, v) for v in c["variants"]]
        except RuntimeError as e:
            error(c["slug"], "fotos", None, {"error": {"message": str(e)}})
            guardar()
            continue
        st, r = api.pedir("POST", "/v1/admin/products", cuerpo)
        if st in (200, 201):
            registro["creados"].append({"slug": r["slug"], "id": r["id"], "nombre": r["name"],
                                        "variantes": len(r["variants"]), "filas": p["filas"]})
            print(f"    ✓ creado ({len(r['variants'])} var.)")
        elif st == 409:
            print("    = ya existía (no se crea otra vez)")
        else:
            error(c["slug"], "crear", st, r)
        guardar()

    for i, ch in enumerate(cambios, start=1):
        c = ch["p"]["cuerpo"]
        print(f"[al día {i}/{len(cambios)}] {c['name']}")
        hecho = []
        if ch["campos"]:
            st, r = api.pedir("PATCH", f"/v1/admin/products/{ch['id']}", ch["campos"])
            if st == 200:
                hecho.append({"producto": ch["campos"]})
            else:
                error(c["slug"], "datos del producto", st, r)
        if ch["foto"]:
            try:
                nueva = {"url": url_de(ch["foto"]), "alt": c["name"]}
            except RuntimeError as e:
                error(c["slug"], "foto", None, {"error": {"message": str(e)}})
            else:
                # Cambia solo la primera foto (la del catálogo); las demás quedan como estaban.
                resto = [{"url": im["url"], "alt": im.get("alt", "")} for im in ch["imagenes"][1:]]
                st, r = api.pedir("PATCH", f"/v1/admin/products/{ch['id']}", {"images": [nueva] + resto})
                if st == 200:
                    hecho.append({"foto": os.path.basename(ch["foto"])})
                else:
                    error(c["slug"], "foto", st, r)
        for v in ch["cambiar"]:
            st, r = api.pedir("PATCH", f"/v1/admin/variants/{v['id']}", v["cambio"])
            if st == 200:
                hecho.append({"variante": v["label"], **v["cambio"]})
            else:
                error(c["slug"], f"variante {v['label']}", st, r)
        for v in ch["crear"]:
            try:
                cuerpo_v = variante_api(c, v)
            except RuntimeError as e:
                error(c["slug"], f"foto de {v['label']}", None, {"error": {"message": str(e)}})
                continue
            st, r = api.pedir("POST", f"/v1/admin/products/{ch['id']}/variants", cuerpo_v)
            if st in (200, 201):
                hecho.append({"variante nueva": v["label"]})
            else:
                error(c["slug"], f"crear variante {v['label']}", st, r)
        registro["actualizados"].append({"slug": c["slug"], "id": ch["id"], "hecho": hecho, "sobran": ch["sobran"]})
        print(f"    ✓ {len(hecho)} cambio(s)" + (f"; sobran sin tocar: {ch['sobran']}" if ch["sobran"] else ""))
        guardar()

    guardar()
    print(f"\nCreados: {len(registro['creados'])}  ·  puestos al día: {len(registro['actualizados'])}  ·  "
          f"errores: {len(registro['errores'])}")
    print(f"Registro: {os.path.relpath(ruta_registro, RAIZ)}")
    if registro["errores"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
