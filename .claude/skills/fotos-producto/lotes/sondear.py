"""Prueba nombres de imagen en un CDN: imprime código, bytes y tamaño del producto (sin guardar nada)."""
import io, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
plantilla = sys.argv[1]
def probar(nombre):
    url = plantilla.replace("{}", nombre)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=40) as r:
            datos = r.read()
        im = Image.open(io.BytesIO(datos)).convert("RGBA")
        bb = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        return f"{nombre}: {len(datos)} B {im.size} producto {(bb[2]-bb[0], bb[3]-bb[1]) if bb else None}"
    except Exception as e:
        return f"{nombre}: ERROR {e}"
nombres = [l.strip() for l in sys.stdin if l.strip()]
with ThreadPoolExecutor(8) as ex:
    for linea in ex.map(probar, nombres):
        print(linea)
