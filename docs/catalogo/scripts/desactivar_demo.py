"""Desactiva en la tienda los productos de demostración del seed (BIZ-02; decisión del usuario del 2026-11-25).

Uso, desde la raíz del repo:
  python -I docs/catalogo/scripts/desactivar_demo.py                     # simula contra http://localhost:4000
  python -I docs/catalogo/scripts/desactivar_demo.py --api https://LA-API --produccion                # simula
  python -I docs/catalogo/scripts/desactivar_demo.py --api https://LA-API --produccion --desactivar   # lo hace

- Cuáles: los productos de apps/api/src/seed/data.ts y de packages/contracts/src/fixtures.ts (45, por su slug).
  Nunca toca un producto del catálogo propuesto.
- Desactivar es el borrado lógico de la API (DELETE /v1/admin/products/:id): dejan de verse en la tienda pero no se
  borran, y se pueden volver a activar desde el panel.
- Credenciales: igual que cargar_catalogo.py (variables de entorno o, en producción, las pide el script).
- En local no hace falta: los demás chats usan esos productos para probar.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import urllib.parse

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from cargar_catalogo import CARGAS, CATALOGO, LOCALES, RAIZ, Api, armar_productos, credenciales, mensaje  # noqa: E402

FUENTES = ("apps/api/src/seed/data.ts", "packages/contracts/src/fixtures.ts")
ESPERADOS = 45  # 39 del seed + 6 de los fixtures (BACK, 2026-11-25)


def slugs_demo():
    """Slugs de los productos del seed: objetos con slug y category (los modelos de celular no tienen category)."""
    patron = re.compile(r'slug:\s*"([a-z0-9-]+)"[^{}]*?category:\s*"', re.S)
    slugs = []
    for f in FUENTES:
        slugs += patron.findall(open(os.path.join(RAIZ, f), encoding="utf-8").read())
    return sorted(set(slugs))


def main():
    ap = argparse.ArgumentParser(description="Desactiva los productos de demostración del seed.")
    ap.add_argument("--api", default=os.environ.get("TIENDA_API", "http://localhost:4000"), help="URL de la API")
    ap.add_argument("--desactivar", action="store_true", help="los desactiva de verdad (sin esto solo simula)")
    ap.add_argument("--produccion", action="store_true", help="confirma que la API no es la local")
    args = ap.parse_args()

    base = args.api.rstrip("/")
    host = urllib.parse.urlparse(base).hostname
    local = host in LOCALES
    if not local and not args.produccion:
        sys.exit(f"{base} no es la API local: agrega --produccion para confirmar que es la tienda de verdad.")

    demo = slugs_demo()
    if len(demo) != ESPERADOS:
        print(f"Ojo: en el seed hay {len(demo)} productos de demostración y se esperaban {ESPERADOS}.")
    catalogo = json.load(open(os.path.join(CATALOGO, "catalogo-propuesto.json"), encoding="utf-8"))
    fotos = json.load(open(os.path.join(CATALOGO, "fotos.json"), encoding="utf-8"))
    del_catalogo = {p["cuerpo"]["slug"] for p in armar_productos(catalogo, fotos, con_014=True)}
    choque = sorted(set(demo) & del_catalogo)
    if choque:
        sys.exit(f"Estos slugs son a la vez de demostración y del catálogo; no toco nada: {choque}")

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
        sys.exit("El usuario no es admin: solo un admin desactiva productos.")

    en_api, pagina = {}, 1
    while True:
        st, r = api.pedir("GET", "/v1/admin/products", consulta={"page": pagina, "pageSize": 60})
        if st != 200:
            sys.exit(f"No pude listar los productos ({st}): {mensaje(r)}")
        en_api.update({p["slug"]: p for p in r["items"]})
        if pagina * r["pageSize"] >= r["total"]:
            break
        pagina += 1

    activos = [en_api[s] for s in demo if s in en_api and en_api[s]["isActive"]]
    inactivos = [s for s in demo if s in en_api and not en_api[s]["isActive"]]
    no_estan = [s for s in demo if s not in en_api]
    print(f"API: {base} ({'local' if local else 'PRODUCCIÓN'})  ·  {'DESACTIVAR' if args.desactivar else 'SIMULACIÓN'}")
    print(f"Productos de demostración: {len(demo)}  ·  activos: {len(activos)}  ·  ya inactivos: {len(inactivos)}"
          f"  ·  no están en esta API: {len(no_estan)}")
    for p in activos:
        print(f"  - {p['slug']} · {p['name']} · {p['category']}")
    if not args.desactivar:
        print("\nSimulación: no se desactivó nada. Para hacerlo de verdad, corre este comando completo "
              "(es el mismo, con --desactivar al final):\n")
        print("python -I docs/catalogo/scripts/desactivar_demo.py " + " ".join(sys.argv[1:] + ["--desactivar"]))
        return
    if not activos:
        print("\nNo hay nada que desactivar.")
        return
    if local:
        print("\nOjo: en local los demás chats usan estos productos para probar.")
    resp = input(f"\nVas a desactivar {len(activos)} productos de demostración en {base}.\n"
                 f"Escribe DESACTIVAR aquí mismo y presiona Enter para seguir (cualquier otra cosa cancela): ")
    if resp.strip() != "DESACTIVAR":
        sys.exit("Cancelado: no se desactivó nada.")

    os.makedirs(CARGAS, exist_ok=True)
    marca = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    registro = {"api": base, "fecha": marca, "desactivados": [], "errores": []}
    for p in activos:
        st, r = api.pedir("DELETE", f"/v1/admin/products/{p['id']}")
        if st == 200:
            registro["desactivados"].append({"slug": p["slug"], "id": p["id"], "nombre": p["name"]})
            print(f"  ✓ {p['slug']}")
        else:
            registro["errores"].append({"slug": p["slug"], "status": st, "mensaje": mensaje(r)})
            print(f"  ✗ {p['slug']} ({st}): {mensaje(r)}")
    ruta = os.path.join(CARGAS, f"{marca}-{host.replace(':', '_')}-demo.json")
    json.dump(registro, open(ruta, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nDesactivados: {len(registro['desactivados'])}  ·  errores: {len(registro['errores'])}")
    print(f"Registro: {os.path.relpath(ruta, RAIZ)}")
    if registro["errores"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
