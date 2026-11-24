"""Descarga y procesa las fotos anotadas (estado "url") del manifiesto y arma una hoja de revisión.

Uso:
  python -I lote.py MANIFIESTO DESCARGAS FOTOS HOJA.jpg [slug ...]
  python -I lote.py MANIFIESTO - FOTOS HOJA.jpg --solo-hoja slug ...   (solo la hoja, sin descargar)

DESCARGAS debe ser una carpeta nueva y vacía (las descargas no son confiables).
Sin slugs, procesa todos los productos en estado "url".
"""
import json
import os
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageDraw, ImageFont

SKILL = os.path.join(os.path.expanduser("~"), "Proyectos", "tienda-celu", ".claude", "skills", "fotos-producto", "fotos_producto.py")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
EXT = {"image/png": ".png", "image/jpeg": ".jpg", "image/jpg": ".jpg", "image/webp": ".webp", "image/gif": ".gif"}
MAX = 30 * 1024 * 1024
OCTETO = ("application/octet-stream", "binary/octet-stream")  # algunos CDN no dicen el tipo; Pillow lo reconoce


def bajar(url, base):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "image/webp,image/png,image/jpeg,image/*;q=0.8"})
    with urllib.request.urlopen(req, timeout=60) as r:
        ct = (r.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        datos = r.read(MAX + 1)
    if len(datos) > MAX:
        raise ValueError("archivo de más de 30 MB")
    if not ct.startswith("image/") and ct not in OCTETO:
        raise ValueError(f"no es una imagen ({ct or 'sin tipo'})")
    path = base + EXT.get(ct, ".img")
    with open(path, "wb") as f:
        f.write(datos)
    return path


def bajar_curl(url, base):
    """Plan B: curl usa los certificados de Windows (algunos sitios fallan con los de Python)."""
    tmp = base + ".img"
    r = subprocess.run(["curl", "-sSL", "-m", "60", "-A", UA, "-o", tmp, "-w", "%{content_type}", url],
                       capture_output=True, text=True, timeout=90)
    ct = r.stdout.split(";")[0].strip().lower()
    if r.returncode != 0 or not (ct.startswith("image/") or ct in OCTETO):
        raise ValueError(f"curl {r.returncode} ({ct or r.stderr.strip()[:80]})")
    path = base + EXT.get(ct, ".img")
    os.replace(tmp, path)
    return path


def procesar(p, descargas, fotos):
    base = os.path.join(descargas, p["slug"])
    try:
        try:
            src = bajar(p["imagen"], base)
        except Exception:  # noqa: BLE001
            src = bajar_curl(p["imagen"], base)
    except Exception as e:  # noqa: BLE001
        return p["slug"], "error", [f"No se pudo descargar: {e}"], None
    out = os.path.join(fotos, p["slug"] + ".webp")
    r = subprocess.run([sys.executable, "-I", SKILL, src, out], capture_output=True, text=True, timeout=300)
    lineas = [x for x in r.stdout.splitlines() if x.startswith("{")]
    if not lineas:
        return p["slug"], "error", [f"Falló el procesado: {(r.stderr or '').strip()[-200:]}"], None
    res = json.loads(lineas[-1])
    if r.returncode != 0:
        return p["slug"], "error", res.get("avisos", []), None
    return p["slug"], ("revisar" if res["avisos"] else "ok"), res["avisos"], out


def hoja(items, fotos, salida):
    T, L, C = 240, 34, 5
    filas = -(-len(items) // C)
    img = Image.new("RGB", (C * T, filas * (T + L)), (225, 228, 232))
    d = ImageDraw.Draw(img)
    try:
        fuente = ImageFont.truetype("arial.ttf", 14)  # con tildes (Windows)
    except OSError:
        fuente = ImageFont.load_default()
    for i, p in enumerate(items):
        x, y = (i % C) * T, (i // C) * (T + L)
        f = os.path.join(fotos, p["slug"] + ".webp")
        if os.path.exists(f) and p["estado"] in ("ok", "revisar"):
            im = Image.open(f).convert("RGB").resize((T - 6, T - 6), Image.LANCZOS)
            img.paste(im, (x + 3, y + 3))
        else:
            d.rectangle((x + 3, y + 3, x + T - 4, y + T - 4), fill=(250, 235, 235))
            d.text((x + 10, y + T // 2), p["estado"].upper(), fill=(160, 0, 0), font=fuente)
        marca = "" if p["estado"] == "ok" else " !"
        d.text((x + 4, y + T + 2), (p["producto"][:34] + marca), fill=(0, 0, 0), font=fuente)
        d.text((x + 4, y + T + 17), (p.get("color") or "")[:34], fill=(90, 90, 90), font=fuente)
    img.save(salida, quality=85)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    solo_hoja = "--solo-hoja" in sys.argv
    man_path, descargas, fotos, salida = args[:4]
    slugs = args[4:]
    man = json.load(open(man_path, encoding="utf-8"))
    por_slug = {p["slug"]: p for p in man["productos"]}
    items = [por_slug[s] for s in slugs] if slugs else [p for p in man["productos"] if p["estado"] == "url"]

    if not solo_hoja:
        os.makedirs(descargas, exist_ok=False)  # nueva y vacía
        os.makedirs(fotos, exist_ok=True)
        with ThreadPoolExecutor(max_workers=6) as ex:
            resultados = list(ex.map(lambda p: procesar(p, descargas, fotos), [p for p in items if p.get("imagen")]))
        for s, estado, avisos, out in resultados:
            p = por_slug[s]
            p.update(estado=estado, avisos=avisos, archivo=(f"docs/catalogo/fotos/{s}.webp" if out else None))
        json.dump(man, open(man_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        for s, estado, avisos, _ in resultados:
            if estado != "ok":
                print(f"{estado}: {s}: {' / '.join(avisos)}")
        print("procesados", len(resultados), "| ok", sum(r[1] == "ok" for r in resultados))
    hoja(items, fotos, salida)
    print("hoja", salida)


if __name__ == "__main__":
    main()
