"""Foto de producto uniforme para Tienda Celu: fondo blanco, producto centrado y sombra suave.

Uso:
  python -I fotos_producto.py ENTRADA SALIDA.webp [--lado 1200] [--margen 0.10] [--sombra 1.0]

- PNG con transparencia (la mayoría de fotos oficiales): usa ese recorte tal cual.
- Fondo blanco o gris muy claro y parejo: lo quita rellenando desde los bordes, así las partes
  blancas del producto no se borran.
- Foto con escena de fondo: no la procesa y avisa (hay que buscar otra foto del producto solo).

Recorta al producto, lo centra en un cuadrado blanco con margen, le pone una sombra suave debajo y
guarda WebP. Imprime una línea JSON con el resultado y los avisos.
"""
import argparse
import json
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageOps

TOL_FONDO = 36  # suma de diferencias R+G+B para considerar un pixel "igual al fondo"


def borde(arr, ancho=2):
    """Pixeles del marco exterior de la imagen (ancho px por lado)."""
    partes = [arr[:ancho], arr[-ancho:], arr[:, :ancho], arr[:, -ancho:]]
    if arr.ndim == 3:
        return np.concatenate([p.reshape(-1, arr.shape[2]) for p in partes])
    return np.concatenate([p.ravel() for p in partes])


def conectado_al_borde(cerca):
    """Pixeles 'parecidos al fondo' unidos al borde (los blancos encerrados en el producto no)."""
    h, w = cerca.shape
    k = max(1, int(np.ceil(max(h, w) / 700)))  # se trabaja en una grilla chica para ir rápido
    H, W = -(-h // k), -(-w // k)
    pad = np.ones((H * k, W * k), dtype=bool)
    pad[:h, :w] = cerca
    chico = pad.reshape(H, k, W, k).all(axis=(1, 3))  # un bloque es fondo solo si todo lo es

    fuera = np.zeros_like(chico)
    fuera[0], fuera[-1], fuera[:, 0], fuera[:, -1] = chico[0], chico[-1], chico[:, 0], chico[:, -1]
    total = -1
    while total != int(fuera.sum()):
        total = int(fuera.sum())
        g = fuera.copy()
        g[1:] |= fuera[:-1]
        g[:-1] |= fuera[1:]
        g[:, 1:] |= fuera[:, :-1]
        g[:, :-1] |= fuera[:, 1:]
        fuera = g & chico

    grande = np.repeat(np.repeat(fuera, k, axis=0), k, axis=1)[:h, :w]
    if k > 1:  # la grilla chica se queda corta junto al producto: crecer un bloque
        m = Image.fromarray(grande.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(2 * k + 1))
        grande = np.asarray(m) > 0
    return grande & cerca


def mascara(im):
    """(alfa HxW uint8 o None, modo)."""
    a = np.asarray(im.getchannel("A"))
    if (borde(a) < 250).mean() > 0.6 and (a < 250).mean() > 0.02:
        bb = Image.fromarray(((a > 8) * 255).astype(np.uint8)).getbbox()
        sub = a[bb[1]:bb[3], bb[0]:bb[2]] if bb else a
        esquinas = [sub[:3, :3], sub[:3, -3:], sub[-3:, :3], sub[-3:, -3:]]
        rectangulo = all((e >= 250).all() for e in esquinas)  # un celular tiene esquinas redondeadas
        if not bb or not rectangulo or (sub >= 250).mean() < 0.98:
            return a.copy(), "transparencia"
        # Una foto opaca (con su fondo claro) dentro de un lienzo transparente, como cuando el CDN
        # rellena hasta el tamaño pedido: se trata la foto como opaca.
        alfa_sub, modo = mascara_opaca(im.crop(bb))
        if alfa_sub is None:
            return a.copy(), "transparencia"
        alfa = np.zeros_like(a)
        alfa[bb[1]:bb[3], bb[0]:bb[2]] = alfa_sub
        return alfa, modo + "_en_lienzo"
    return mascara_opaca(im)


def mascara_opaca(im):
    rgb = np.asarray(im.convert("RGB")).astype(np.int16)
    marco = borde(rgb)
    fondo = np.median(marco, axis=0)
    parejo = (np.abs(marco - fondo).sum(axis=1) <= TOL_FONDO).mean()
    if fondo.min() < 200 or parejo < 0.85:
        return None, "fondo_con_escena"

    cerca = np.abs(rgb - fondo).sum(axis=2) <= TOL_FONDO
    fuera = conectado_al_borde(cerca)
    alfa = Image.fromarray(np.where(fuera, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    return np.asarray(alfa), "fondo_claro"


def componer(im, alfa, lado, margen, sombra):
    bb = Image.fromarray(((alfa > 10) * 255).astype(np.uint8)).getbbox()
    if not bb:
        raise ValueError("no se encontró el producto en la imagen")
    rgba = im.copy()
    rgba.putalpha(Image.fromarray(alfa))
    prod = rgba.crop(bb)

    caja = lado * (1 - 2 * margen)
    escala = min(caja / prod.width, caja / prod.height)
    prod = prod.resize((max(1, round(prod.width * escala)), max(1, round(prod.height * escala))), Image.LANCZOS)

    lienzo = Image.new("RGBA", (lado, lado), (255, 255, 255, 255))
    x = (lado - prod.width) // 2
    y = (lado - prod.height) // 2 - (round(lado * 0.012) if sombra else 0)  # un poco arriba: aire para la sombra
    if sombra:
        a = prod.getchannel("A")
        # (desplazamiento hacia abajo, desenfoque, opacidad) como fracción del lado: una sombra amplia y
        # suave más una de contacto, corta y un poco más marcada.
        for off, blur, op in ((0.022, 0.025, 0.28 * sombra), (0.006, 0.006, 0.15 * sombra)):
            s = Image.new("L", (lado, lado), 0)
            s.paste(a.point(lambda v, op=op: min(255, int(v * op))), (x, y + round(lado * off)))
            capa = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
            capa.putalpha(s.filter(ImageFilter.GaussianBlur(lado * blur)))
            lienzo.alpha_composite(capa)
    lienzo.alpha_composite(prod, (x, y))
    return lienzo.convert("RGB"), escala, (bb[2] - bb[0], bb[3] - bb[1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada")
    ap.add_argument("salida")
    ap.add_argument("--lado", type=int, default=1200)
    ap.add_argument("--margen", type=float, default=0.10)
    ap.add_argument("--sombra", type=float, default=1.0, help="intensidad de la sombra (0 = sin sombra, 1.5 = más marcada)")
    args = ap.parse_args()

    im = ImageOps.exif_transpose(Image.open(args.entrada)).convert("RGBA")
    alfa, modo = mascara(im)
    res = {"entrada": args.entrada, "salida": args.salida, "original": im.size, "modo": modo, "avisos": []}
    if alfa is None:
        res["avisos"].append("La foto tiene escena de fondo: busca una del producto solo (fondo blanco o transparente).")
        print(json.dumps(res, ensure_ascii=False))
        sys.exit(2)

    img, escala, prod_px = componer(im, alfa, args.lado, args.margen, args.sombra)
    img.save(args.salida, "WEBP", quality=88, method=6)
    res.update(productoPx=prod_px, escala=round(escala, 2))
    if escala > 2:
        res["avisos"].append(f"Baja resolución: el producto mide {prod_px[0]}x{prod_px[1]} px en la original; se ve borroso.")
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
