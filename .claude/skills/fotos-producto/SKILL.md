---
name: fotos-producto
description: Consigue y prepara las fotos de producto de Tienda Celu. Busca la foto oficial de cada modelo en la página de la marca, la descarga en alta y la deja uniforme (cuadrado blanco de 1200 px, producto centrado con margen y sombra suave, WebP) lista para subir a Cloudinary. Úsala cuando haya que poner, cambiar o revisar fotos de celulares, tablets, parlantes, cargadores, estuches o accesorios.
---

# Fotos de producto

Resultado: WebP de 1200×1200, fondo blanco, producto centrado (ocupa el 80 % del lado) con una sombra
suave debajo. Encaja con `ProductThumb` (`aspect-square bg-white object-contain`).

## 1. Encontrar la foto oficial

Sirve la foto del producto solo (packshot), con fondo transparente o blanco. No sirven las de ambiente
ni las de reseñas (`photos-us.bazaarvoice.com`). Busca con `firecrawl_search`, `sources: ["images"]` e
`includeDomains` con el dominio de la marca, y pide la versión grande:

| Marca | Dónde está | Cómo pedirla grande y con transparencia |
|---|---|---|
| Samsung | `images.samsung.com/is/image/samsung/p6pim/<país>/<sku>/gallery/...` (sirve otro país con el mismo modelo: `us`, `levant`, `africa_en`…). Buscar con `includeDomains: ["samsung.com"]` (solo `images.samsung.com` no trae nada). | Cambiar lo que va después de `?` por `?wid=2400&hei=2400&fmt=png-alpha`. Las `-thumb-` miden 330 px: no sirven. Cargadores: usar las de `p6pim/us/` (enchufe de patas planas, como en Colombia). |
| Apple iPhone | `store.storeimages.cdn-apple.com/1/as-images.apple.com/is/iphone-<n>-finish-select-<aaaamm>-<pulgadas>-<color>` (p. ej. `iphone-16-pro-finish-select-202409-6-3inch-blacktitanium`) | `?wid=4000&hei=2250&fmt=png` (es un banner gris; el script quita el fondo). Desde 2025 también hay `iphone-17-pro-finish-select-cosmicorange-202509` con `?wid=2000&hei=2000&fmt=png-alpha`. |
| Apple accesorios | Mismo CDN con el número de parte: `MHJA3` (20 W), `MUQ93`, `MQKJ3`, `MW2M3`, `MW5M3`, `MTJY3`, `MUWA3`, `MX2D3`, `MME73`, `MXP63`, `MXP93`, `MGKN4`, `MWR03` | `?wid=2000&hei=2000&fmt=png-alpha`. Si no se sabe el nombre, buscar en `apple.com` y quitar `_FMT_WHH`, `_AV1`, `_AV2` del nombre. |
| JBL / Harman Kardon | `jbl.com` o `harmankardon.com` `/dw/image/v2/BFND_PRD/on/demandware.static/...png` | Quitar `?sw=..&sh=..`: la original mide 1605 px. Buscar "`<modelo>` black hero"; las `Lifestyle` son de ambiente. |
| Xiaomi / Redmi / Poco | `i0X.appmifile.com/<n>_item_<país>/...png` (página "buy") o `<n>_operator_sg/...` (página "specs") | Tal cual (1600 px). Evitar `fly-birds` (publicidad) y las de la India con texto en la pantalla. |
| Motorola | `pX-ofp.static.pub//fes/cms/...png` o `pX-ofp.static.pub/MOTO/...png` | Tal cual (1000 px). Ojo con las que traen un moto tag al lado. |
| ZTE / nubia | `ztedevices.com/content/dam/zte-devices/global/products/smartphones/<línea>/<slug>/<Nombre>-front.png` o `nubia.com/...` | Tal cual (1200 px). Se pueden adivinar y probar con `lotes/sondear.py`. |
| Honor | `honor.com/content/dam/honor/common/product-list/.../<modelo>-<color>-list.png` | 500 px. Python no reconoce su certificado: el script de tandas reintenta con curl. |
| Tecno / Infinix / itel | `d13pvy8xd75yde.cloudfront.net/...` (Tecno, página "tech-specs", 800 px), `global.pro.infinixmobility.com/media/wysiwyg/...` (Infinix), `itel-life.com/fileadmin/...` (itel) | Tal cual. |
| Amazon (Echo) | `m.media-amazon.com/images/I/<id>._AC_SL1500_.jpg` | Varias traen fondo de ambiente: el script las rechaza. |
| Otras | Página del producto en el sitio de la marca | La imagen más grande con fondo blanco o transparente. Nunca fotos de otras tiendas (Mercado Libre, Éxito…). |

El color de la foto debe ser el que se vende. Si la lista no dice color, avisa al usuario.
Las fotos oficiales son de las marcas: úsalas solo para mostrar el producto que se vende. Los usados y
reacondicionados llevan fotos reales de la unidad.

## 2. Descargar

Cada tanda va en una carpeta nueva y vacía del scratchpad. Las descargas no son confiables: no se corre
nada desde esa carpeta y Python va siempre con `-I`.

```bash
mkdir -p "$SCRATCH/descargas"
curl -sL -m 40 -A "Mozilla/5.0" -o "$SCRATCH/descargas/<slug>.png" "<url>"
```

## 3. Procesar y revisar

```bash
python -I .claude/skills/fotos-producto/fotos_producto.py "$SCRATCH/descargas/<slug>.png" "<carpeta>/<slug>.webp"
python -I .claude/skills/fotos-producto/hoja_contacto.py "<carpeta>/revision.jpg" "<carpeta>"/*.webp
```

Opciones: `--lado 1200`, `--margen 0.10`, `--sombra 1.0` (0 = sin sombra, 1.5 = más marcada).
Imprime una línea JSON; revisa `avisos`:
- "Baja resolución": busca una foto más grande.
- "escena de fondo" (sale con código 2): busca el packshot.

Mira la hoja de contacto antes de subir nada.

## Muchos productos a la vez (tandas)

Los scripts de `lotes/` llevan un manifiesto (`docs/catalogo/fotos.json`, un registro por producto con
estado, fuente, color y notas). Siempre con `python -I`:

1. `armar_manifiesto.py CATALOGO.json fotos.json`: crea o completa el manifiesto (conserva lo avanzado).
2. `poner_url.py fotos.json` con líneas `slug | url | página | color | nota` por stdin (los campos pueden ir
   vacíos; url `-` = sin foto, con el motivo en la nota).
3. `lote.py fotos.json <descargas nueva> docs/catalogo/fotos <hoja.jpg> [slugs]`: descarga y procesa los que
   están en estado `url` y deja `ok`, `revisar` (baja resolución) o `error`.
4. Mirar la hoja; si una foto no sirve (texto encima, accesorio de más, otro modelo), cambiar la url y repetir.
5. `paginas.py fotos.json docs/catalogo/fotos <carpeta>`: páginas de revisión para el usuario.

Si la lista no dice el modelo exacto, no adivinar: marcar sin foto y preguntar.

## 4. Subir

A Cloudinary con `POST /v1/admin/uploads/product-image` (API-08, contrato 0.11.0: JPG, PNG o WebP de
máximo 10 MB, solo admin). La respuesta trae la `url` que va en `images` del producto o de la variante.
Necesita `CLOUDINARY_URL` en la API; es secreto y lo pone el usuario. Si falla, mira primero
`GET /v1/admin/uploads/status`.
