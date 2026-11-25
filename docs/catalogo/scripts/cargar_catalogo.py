"""Carga el catálogo propuesto en la tienda por la API del panel (BIZ-02).

Uso, desde la raíz del repo:
  python -I docs/catalogo/scripts/cargar_catalogo.py                 # simula contra http://localhost:4000
  python -I docs/catalogo/scripts/cargar_catalogo.py --cargar        # carga de verdad en local
  python -I docs/catalogo/scripts/cargar_catalogo.py --api https://LA-API --produccion          # simula en producción
  python -I docs/catalogo/scripts/cargar_catalogo.py --api https://LA-API --produccion --cargar

- Qué carga: las filas con "Sí" en "¿Primera carga?" del Excel (reglas.py), agrupadas por producto, con el precio
  de venta del JSON, 5 unidades y el CPO como reacondicionado A con 100 % de batería.
- Credenciales: variables de entorno TIENDA_ADMIN_EMAIL y TIENDA_ADMIN_PASSWORD; en producción, si faltan, el script
  las pide (la clave sin mostrarla). En local, si faltan, usa el usuario de desarrollo que documenta
  apps/api/README.md (solo sirve en localhost). Nunca van en el código ni en el chat.
- Fotos: sube cada archivo de docs/catalogo/fotos/ por la API (Cloudinary) una sola vez y guarda el link en
  docs/catalogo/cargas/fotos-subidas.json, por API.
- No repite: si ya hay un producto con el mismo slug, lo salta. Se puede correr varias veces.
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
    CONECTOR, FOTO_LISTA, STOCK_INICIAL, calidad, condicion, etiqueta, foto_por_producto, motivos_sin_carga,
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


def armar_productos(catalogo, fotos):
    """Productos a crear (cuerpo para la API, sin links de fotos todavía) a partir de las filas cargables."""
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
        cargables = [it for it in filas if not motivos_sin_carga(it, foto_prod[(categoria, nombre)])]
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
            "quality": calidad(categoria), "images": [{"_foto": principal["archivo"], "alt": nombre}],
            "variants": variantes,
        }
        if CONECTOR.get(nombre):
            cuerpo["connector"] = CONECTOR[nombre]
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


def main():
    ap = argparse.ArgumentParser(description="Carga el catálogo propuesto en la tienda (BIZ-02).")
    ap.add_argument("--api", default=os.environ.get("TIENDA_API", "http://localhost:4000"), help="URL de la API")
    ap.add_argument("--cargar", action="store_true", help="carga de verdad (sin esto solo simula)")
    ap.add_argument("--produccion", action="store_true", help="confirma que la API no es la local")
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
    productos = armar_productos(catalogo, fotos)
    if args.producto:
        productos = [p for p in productos if p["cuerpo"]["slug"] in set(args.producto)]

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

    nuevos = [p for p in productos if p["cuerpo"]["slug"] not in existentes]
    ya = [p for p in productos if p["cuerpo"]["slug"] in existentes]
    if args.solo is not None:
        nuevos = nuevos[: args.solo]

    cache_todo = json.load(open(CACHE_FOTOS, encoding="utf-8")) if os.path.exists(CACHE_FOTOS) else {}
    cache = cache_todo.setdefault(base, {})
    por_subir = sorted({f for p in nuevos for f in fotos_del(p)
                        if f not in cache or cache[f]["sha256"] != sha256(os.path.join(RAIZ, f))})

    variantes = sum(len(p["cuerpo"]["variants"]) for p in nuevos)
    print(f"API: {base} ({'local' if local else 'PRODUCCIÓN'})  ·  {'CARGA' if args.cargar else 'SIMULACIÓN'}")
    print(f"Productos del catálogo que entran: {len(productos)} ({sum(len(p['filas']) for p in productos)} filas)")
    muestra = ", ".join(p["cuerpo"]["slug"] for p in ya[:8]) + (", …" if len(ya) > 8 else "")
    print(f"Ya existen (mismo slug, se saltan): {len(ya)}" + (f": {muestra}" if ya else ""))
    print(f"Por crear: {len(nuevos)} productos, {variantes} variantes, {STOCK_INICIAL} unidades cada una")
    print(f"Fotos por subir: {len(por_subir)} (ya subidas a esta API: {len(cache)})")
    print("Por categoría:", dict(Counter(p["cuerpo"]["category"] for p in nuevos)))
    for p in nuevos:
        c = p["cuerpo"]
        precios = [v["priceCop"] for v in c["variants"]]
        rango = pesos(min(precios)) + (f" a {pesos(max(precios))}" if max(precios) != min(precios) else "")
        print(f"  + {c['slug']} · {c['name']} · {len(c['variants'])} var. · {rango}")

    if not args.cargar:
        print("\nSimulación: no se subió ni se creó nada. Para cargar, agrega --cargar.")
        return

    st, r = api.pedir("GET", "/v1/admin/uploads/status", consulta={"check": "true"})
    if st != 200 or not r.get("productImages") or r.get("verified") is False:
        sys.exit(f"La API no puede subir fotos a Cloudinary: {mensaje(r)}")
    if not local:
        resp = input(f"\nVas a crear {len(nuevos)} productos en {base}. Escribe CARGAR para seguir: ")
        if resp.strip() != "CARGAR":
            sys.exit("Cancelado: no se subió ni se creó nada.")

    os.makedirs(CARGAS, exist_ok=True)
    marca = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    registro = {"api": base, "fecha": marca, "creados": [], "existian": [p["cuerpo"]["slug"] for p in ya], "errores": []}
    ruta_registro = os.path.join(CARGAS, f"{marca}-{host.replace(':', '_')}.json")

    def guardar():
        json.dump(cache_todo, open(CACHE_FOTOS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        json.dump(registro, open(ruta_registro, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    for i, p in enumerate(nuevos, start=1):
        c = p["cuerpo"]
        print(f"[{i}/{len(nuevos)}] {c['name']}")
        error = None
        for f in fotos_del(p):
            ruta = os.path.join(RAIZ, f)
            h = sha256(ruta)
            if f in cache and cache[f]["sha256"] == h:
                continue
            st, r = api.subir_foto(ruta)
            if st not in (200, 201):
                error = {"slug": c["slug"], "paso": f"subir {f}", "status": st, "mensaje": mensaje(r)}
                break
            cache[f] = {"sha256": h, "url": r["url"], "subida": marca}
        if error:
            print(f"    ✗ {error['paso']}: {error['mensaje']}")
            registro["errores"].append(error)
            guardar()
            continue
        cuerpo = json.loads(json.dumps(c))
        cuerpo["images"] = [{"url": cache[img.pop("_foto")]["url"], **img} for img in cuerpo["images"]]
        for v in cuerpo["variants"]:
            if v.get("_foto"):
                v["images"] = [{"url": cache[v.pop("_foto")]["url"], "alt": f"{c['name']} · {v['label']}"}]
        st, r = api.pedir("POST", "/v1/admin/products", cuerpo)
        if st in (200, 201):
            registro["creados"].append({"slug": r["slug"], "id": r["id"], "nombre": r["name"], "variantes": len(r["variants"]),
                                        "filas": p["filas"]})
            print(f"    ✓ creado ({len(r['variants'])} var.)")
        elif st == 409:
            registro["existian"].append(c["slug"])
            print("    = ya existía (se salta)")
        else:
            registro["errores"].append({"slug": c["slug"], "paso": "crear", "status": st, "mensaje": mensaje(r)})
            print(f"    ✗ crear ({st}): {mensaje(r)}")
        guardar()

    guardar()
    print(f"\nCreados: {len(registro['creados'])}  ·  ya existían: {len(registro['existian'])}  ·  "
          f"errores: {len(registro['errores'])}")
    print(f"Registro: {os.path.relpath(ruta_registro, RAIZ)}")
    if registro["errores"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
