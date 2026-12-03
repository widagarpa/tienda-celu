# Changelog del contrato (`packages/contracts`)

Cada cambio al contrato se anota aquí: fecha, qué cambió, si rompe compatibilidad y quién debe ajustarse.

## 0.1.0 — 2026-11-21 (Paso 0)

Versión inicial.

- **Catálogo**: `Category` (celulares, forros, vidrios, cargadores, audio, gaming, accesorios),
  `Quality` (original/aaa/generico), `Condition` (nuevo | reacondicionado + grado A/B/C + batería),
  `PhoneModel` (con `aliases`), `Variant` (SKU con precio, stock y condición), `Product`,
  `ProductSummary`, `ProductListQuery`, `ProductListResponse`.
- **Pedidos**: `CartItem`, `CartQuoteRequest`/`CartQuote`, `CheckoutRequest` (WhatsApp colombiano
  obligatorio, `acceptsTerms`), `PaymentMethod` (wompi, mercadopago, transferencia, contraentrega),
  `OrderStatus`, `Order` (código `TC-XXXXXX`), `PaymentInstructions`, `CheckoutResponse`, `OrderTracking`.
- **Chat**: `ChatRequest`, `ChatStreamEvent` (SSE: text, products, handoff, done, error).
- **Errores**: `ApiError` con `ErrorCode`.
- **Rutas**: `endpoints` + `buildPath()` — health, products, phone-models, cart/quote, checkout,
  orders/track, chat.
- **Fixtures**: 4 modelos de celular y 6 productos de ejemplo (`@tienda-celu/contracts/fixtures`).

Pendiente de definir por el Chat BACK: rutas `/v1/admin/*` (auth, CRUD de productos, pedidos).

## 0.2.0 — 2026-11-21 (Chat BACK) — retrocompatible

Nada existente cambia de forma; el front no necesita ajustes para seguir funcionando.

- **`ProductSummary`**: nuevos campos OPCIONALES `phoneModelId` y `compatibleModelIds` (propuesta del
  Chat FRONT). La API ya los envía en `GET /v1/products`, así el front puede dejar de pedir el detalle
  de cada producto para saber su compatibilidad (`listCatalogForHome`).
- **Admin (`src/admin.ts`, exportado desde el índice)**: `adminEndpoints` con las rutas `/v1/admin/*`
  (auth login/logout/me, productos, variantes, ajuste de stock y bitácora, inventario, pedidos y su
  estado, modelos de celular) y sus esquemas: `StaffRole`, `StaffUser`, `AdminLoginRequest/Response`,
  `AdminProduct`, `AdminVariant`, `AdminProductCreate/Update`, `AdminVariantCreate/Update`,
  `AdminProductListQuery/Response`, `StockAdjustment(Response)`, `InventoryQuery/Item/Response`,
  `InventoryMovement`, `AdminOrderListQuery/Summary/ListResponse`, `AdminOrder`
  (= `Order` + `allowedNextStatuses`), `UpdateOrderStatusRequest`, `AdminPhoneModelCreate/Update`,
  `OkResponse`, `QueryBoolean`. Los esquemas de entrada no llevan `.default()` para que un PATCH
  parcial no pise campos. Para el Chat FRONT (WEB-13, panel admin).

Notas para el Chat FRONT (comportamiento de la API real, sin cambios de contrato):
- `checkout` responde **201** (el cliente usa `res.ok`, así que no cambia nada).
- `inStockOnly=false` en la query se trata como "sin filtro" (con `z.coerce.boolean` el texto
  `"false"` sería `true`; la API lo corrige antes de validar).
- Búsqueda: el mock separaba "ps5" → "ps 5" con `/([a-z])(\d)/`, que convertía "a15" en "a1 a 15".
  La API usa `\d+`. **Arreglado también en el mock** al unir las ramas.
- `phoneModelId` acepta también el slug del modelo (`?phoneModelId=iphone-13`).

## 0.17.0 — 2026-12-02 (Chat BACK) — retrocompatible: subcategorías desde el panel

Decisión del usuario (chat FRONT): las subcategorías se manejan desde el panel y no desde una lista fija.
✅ Implementado en la API (rama `claude/bold-pascal-41e3fd`, sale de `feat/back` con 0.16.0). Falta en el FRONT:
`/admin/subcategorias`, el selector del producto, los filtros de /buscar y los botones de la portada.

- **Base de datos:** tabla `Subcategory` (`id`, `category`, `key`, `label` 1–40, `position`, `isActive`), `key` única
  por categoría. La migración `20261202180000_subcategorias` siembra con SQL las de `SUBCATEGORIES` de 0.16.0, en el
  mismo orden (ids `sc_<categoría>_<key>`): nada de lo cargado cambia. `Product.subcategory` sigue siendo texto (la key).
- **Público:** `endpoints.listSubcategories` `GET /v1/subcategories` → `SubcategoryListResponse { items: SubcategoryItem[] }`
  (`id`, `category`, `key`, `label`, `position`): solo activas, por categoría y posición, sin conteo de productos.
- **Admin (`adminEndpoints`, solo rol admin; staff 403):**
  - `listSubcategories` `GET /v1/admin/subcategories` → `AdminSubcategoryListResponse`: todas, también inactivas, con
    `isActive` y `productCount` (productos activos o no que la usan).
  - `createSubcategory` `POST /v1/admin/subcategories` `{ category, label }` → 201 `AdminSubcategory`. La `key` sale del
    nombre ("Power banks" → `power-banks`) y queda de última. 409 (`details.field: "label"`) si ese nombre ya existe en la
    categoría, sin importar mayúsculas ni tildes. Si la key está ocupada por una renombrada, se usa `-2`, `-3`…
  - `updateSubcategory` `PATCH /v1/admin/subcategories/:id` `{ label?, position?, isActive? }`. Renombrar **no cambia la
    key** (productos y enlaces `?subcategory=` siguen sirviendo) y reindexa la búsqueda de sus productos. 409 si el nombre
    nuevo ya existe en la categoría.
  - `deleteSubcategory` `DELETE /v1/admin/subcategories/:id` → `{ ok: true }`; 409 si algún producto la usa
    (`details.productCount`): el panel ofrece desactivarla.
  - `reorderSubcategories` `PUT /v1/admin/subcategories/order` `{ category, ids }`: `ids` son **todas** las de la
    categoría (también inactivas) en el orden nuevo; si falta, sobra o se repite alguna → 400. Responde la lista completa
    como `listSubcategories`.
- **Productos:** al crear o editar, `subcategory` tiene que ser una subcategoría **activa** de su categoría (antes:
  `SUBCATEGORIES`), si no → 400 `details.field: "subcategory"`. Reenviar la que el producto ya tiene se acepta aunque esté
  desactivada. Cambiar de categoría sin mandar subcategoría la quita si no es una activa de la nueva.
- **Desactivada:** sus productos la conservan y `?subcategory=<key>` sigue filtrando, pero no sale en
  `GET /v1/subcategories` (filtros, menú, selector).
- **Búsqueda:** el nombre que entra al texto de búsqueda sale de la tabla (`buildSearchText` recibe `subcategoryLabel`).
- **`SUBCATEGORIES` / `subcategoryLabel` / `isSubcategoryOf`** quedan como lista inicial y de respaldo sin red; pueden
  no traer las nuevas ni los nombres cambiados. El front debe leer los nombres de `GET /v1/subcategories` (o del admin).

## 0.16.0 — 2026-12-02 (Chat BACK) — retrocompatible: cupones (API-12)

Pedido del usuario: "una sección en admin, donde se creen los promo codes y ponerles las reglas de duración".
✅ Implementado en la API (`feat/back`). Falta la pantalla del panel (FRONT, `/admin`) y mostrar el cupón en el checkout.

- **Admin (`adminEndpoints`, solo rol admin):** `listCoupons` `GET /v1/admin/coupons` (`{ items }`, más nuevos
  primero), `createCoupon` `POST /v1/admin/coupons` (201) y `updateCoupon` `PATCH /v1/admin/coupons/:id`.
  Desactivar = `PATCH { isActive: false }` (no hay DELETE). Esquemas: `CouponType` (`porcentaje` 1–100 | `monto`
  en COP), `CouponStatus` (`vigente`, `programado`, `vencido`, `agotado`, `inactivo`, calculado),
  `CouponCode` (3–20 letras, números, `-` o `_`; se guarda en mayúsculas), `AdminCoupon`,
  `AdminCouponListResponse`, `AdminCouponCreate`, `AdminCouponUpdate`.
  - Reglas: vigencia `startsAt` / `endsAt` (opcionales), `isActive`, `minSubtotalCop` (subtotal de productos, sin
    envío), `maxUses` y `maxUsesPerWhatsapp` (opcionales), `usedCount` (solo lectura).
  - En el PATCH, `null` quita una fecha o un límite; el código no se puede cambiar.
  - Errores: 400 con `details.field` (`value` si el porcentaje pasa de 100; `endsAt` si termina antes de empezar),
    409 si el código ya existe, 404 si el id no existe.
- **`CartQuote`:** nuevos opcionales `coupon: { code, discountCop }` (cuando aplica) y `couponError` (por qué no
  aplica; el mismo texto también va en `warnings`). Ejemplos: "El cupón NAVIDAD venció el 31 de diciembre de 2026.",
  "… ya se agotó.", "… no está activo.", "… empieza a regir el …", "… aplica en compras desde $ 100.000 (sin
  contar el envío).", "El cupón X no existe. Revisa que esté bien escrito."
- **Checkout:** `couponCode` (ya existía) ahora se aplica. Si no aplica → 400 con el mismo mensaje y
  `details.couponCode`. Si otro pedido se llevó el último uso en ese instante → 409. Con `maxUsesPerWhatsapp` →
  400 "Ya usaste el cupón X con este WhatsApp."
- **`Order`:** nuevo opcional `couponCode` (en mayúsculas). El descuento va dentro de `discountCop`.
- **Descuento:** porcentaje sobre el subtotal de productos (redondeado hacia abajo), o monto fijo; nunca más que el
  subtotal y nunca sobre el envío. Con retoma: primero el cupón y luego la retoma sobre lo que queda; `discountCop`
  es la suma. El envío gratis se calcula con el subtotal antes del descuento.
- **Usos:** se cuentan en la misma transacción del pedido con un UPDATE condicional (como el stock). Cancelar un
  pedido (panel o vencimiento) devuelve el uso.

## 0.15.0 — 2026-12-02 (Chat BACK) — ⚠️ el rastreo público ya no trae el detalle

Revisión de seguridad B2, decisión del usuario ("Sí, eso mejoraría la privacidad"): con solo el código del pedido
ya no se ven productos, total, ciudad ni notas de la tienda. ✅ Implementado en la API (`feat/back`).

- **`GET /v1/orders/track/:code`** devuelve la versión pública: código, estado, fechas del historial (sin
  `note`), `createdAt`, `fulfillmentMethod`, `paymentMethod`, `payment`, `hasPaymentProof` y el nuevo
  `detailHidden: true`.
- **Nuevo `trackOrderDetail`**: `POST /v1/orders/track/:code` con `{ whatsapp }` (`TrackOrderDetailRequest`)
  devuelve el `OrderTracking` completo. Código inexistente o WhatsApp distinto → el mismo 404.
  Límite de 30/min por IP (igual que el GET).
- **`OrderTracking`**: `items`, `totalCop` y `city` pasan a **opcionales**; nuevo `detailHidden` opcional.
  **Rompe la web:** `apps/web/src/app/(tienda)/pedido/[code]/page.tsx` (líneas 79 y 86) no compila. El FRONT
  pide el WhatsApp en `/pedido/[código]` cuando llega `detailHidden` y llama `trackOrderDetail`. Se une a `main`
  junto con ese cambio. `POST /v1/payments/wompi/verify` sigue devolviendo el detalle completo.

## 0.14.0 — 2026-11-25 (Chat BACK) — ⚠️ agrega valores a `Category`

Pedido del CATÁLOGO para cargar el catálogo real: 52 filas que no cabían en las categorías de antes.
✅ Implementado en la API (`feat/back`).

- **`Category`** suma `tablets`, `computadores`, `relojes`, `movilidad` y `otros`. **Rompe a quien valida
  estricto:** la web valida las respuestas con zod, y `categoryMeta: Record<Category, …>`
  (`apps/web/src/lib/categories.ts`) no compila sin las 5 nuevas. Por eso se une a `main` junto con el cambio del
  FRONT y se despliegan API y web a la vez. El CATÁLOGO carga esas filas solo después.
- **Subcategoría opcional.** Nuevo `src/subcategories.ts`, sin zod; sale en el índice y en
  `@tienda-celu/contracts/subcategories`. `SUBCATEGORIES[category]` es una lista de `{ key, label }`, con
  `isSubcategoryOf`, `subcategoryLabel` y `BASIC_PHONES_SUBCATEGORY`. Lista inicial (la del CATÁLOGO):
  - celulares: smartphones, telefonos-basicos
  - cargadores: cargadores, cables, adaptadores, power-banks
  - audio: audifonos, parlantes, asistentes-de-voz
  - gaming: consolas
  - accesorios: para-ipad
  - tablets: ipad, tablets-android
  - computadores: macbook, portatiles
  - relojes: smartwatch, bandas
  - movilidad: scooters
  - otros: drones, internet-satelital
  - forros y vidrios: sin subcategorías
- `Product.subcategory`, `ProductSummary.subcategory` y `AdminProductSummary.subcategory` son **opcionales** y
  de texto (no enum): una subcategoría nueva no rompe.
- `AdminProductCreate/Update.subcategory`: la clave (slug), o `null` para quitarla. Si no es de la lista de la
  categoría, la API responde 400. Si un PATCH cambia la categoría sin mandar subcategoría y la anterior ya no
  aplica, la API la quita.
- `ProductListQuery.subcategory` (slug) filtra `GET /v1/products` y se combina con `category`.
- **Compatibilidad** (`fitsPhoneModel` y la API): `NOT_FOR_PHONES_SUBCATEGORIES = ["para-ipad"]`. Un accesorio de
  esas subcategorías ya no es universal, aunque no liste modelos: Apple Pencil o Magic Keyboard no salen en
  "¿Cuál es tu celular?" ni en el filtro iPhone/Android. Si lista modelos, manda la lista. `CompatibleProduct`
  acepta `subcategory`, que es opcional.
- En la API, sin cambio de contrato:
  - La búsqueda incluye el nombre de la subcategoría: "power bank" encuentra la subcategoría Power banks.
  - Sinónimos nuevos: tableta → tablet, laptop → portátil, manilla → banda, patineta → scooter.
  - El filtro iPhone/Android deja por fuera los `telefonos-basicos`.
- Migración `20261125120000_categorias_y_subcategoria`: valores nuevos del enum y columna `Product.subcategory`.
  Solo agrega.

Para el Chat FRONT:
- `categoryMeta` (nombre e ícono) para las 5 nuevas, y su lugar en `categoryOrder` y en el menú. Nombres que
  propuso el CATÁLOGO: Tablets, Computadores, Relojes y bandas, Movilidad eléctrica y Más tecnología.
- Opcional: chips o menú de subcategorías con `SUBCATEGORIES` (`subcategoryLabel` da el nombre) y `?subcategory=`.
- Panel: selector de subcategoría en el formulario de producto. Las opciones cambian con la categoría, y `null`
  la quita.
- El mock (`apps/web/src/lib/api/mock.ts`) puede copiar los sinónimos nuevos.
- Donde la web llame a `fitsPhoneModel` en el navegador, pásale `subcategory`. Si no llega, un accesorio
  "para-ipad" vuelve a contar como universal.

Para el Chat CATÁLOGO:
- Manda `subcategory` con la clave, no con el nombre visible: "power-banks", no "Power banks".
- Cuando 0.14.0 esté en producción, los productos ya cargados se completan con
  `PATCH /v1/admin/products/:id { subcategory }`. Los teléfonos básicos con `telefonos-basicos` salen del
  filtro Android.

## 0.13.0 — 2026-11-24 (Chat BACK) — retrocompatible

Arreglos de la **revisión del panel antes del deploy** (API-08, pedidos, API-15). ✅ Implementado en la API.

- `AdminVariantCreate.sku` ahora es **opcional**. Si no viene, la API genera uno único con el nombre del
  producto y de la variante: "Forro de silicona para control PS5" + "Negro" → `FOR-SIL-CON-NEG`; si ya existe,
  `-2`, `-3`… Aplica al crear un producto y al agregar una variante. La respuesta trae el SKU generado.
  Editar (`AdminVariantUpdate`) no cambia.
- `AdminOrderListQuery.toShip` (`true`/`false`): **por despachar** = `pagado` + `pendiente` con
  `contraentrega` (se paga al recibir). Se combina con `q`; si viene, ignora `status`.
- Sin cambio de esquema, retomas: `allowedNextStatuses` ahora incluye `oferta_enviada` aunque todavía no
  haya oferta, porque se llega poniendo `finalOfferCop`. Antes el panel no mostraba el formulario de
  oferta. `PATCH` con `status: "oferta_enviada"` sin oferta → 400 "escribe el valor".

Para el Chat FRONT:
- El SKU puede quedar vacío en el formulario; no lo envíes si está en blanco.
- La tarjeta "Por despachar" de la portada y su enlace: `GET /v1/admin/orders?toShip=true`.

## 0.12.0 — 2026-11-24 (Chat BACK) — retrocompatible

**Fotos rápidas** (API-08). Que el peso de las fotos no le quite velocidad a la tienda.

- **API: cada foto se guarda ya achicada.** La subida firma la transformación "incoming"
  `c_limit,w_1600,h_1600` (`PRODUCT_IMAGE_MAX_PX = 1600`). Una foto de celular de 4000 px y varios MB
  queda en máximo 1600 px por lado, sin agrandar nunca las pequeñas.
- **Nuevo `src/images.ts` (sin zod, entrada `@tienda-celu/contracts/images`):**
  - `cloudinaryImageUrl(url, { width, quality? })` → la misma foto del ancho pedido, en AVIF o WebP según
    el navegador (`f_auto`), con calidad automática (`q_auto`) y sin agrandar (`c_limit`), servida desde el
    CDN de Cloudinary. Un link que no es de Cloudinary se devuelve igual.
  - `cloudinaryLoader` (con la forma del `loader` de next/image) e `isCloudinaryUrl`.
- `package.json` del contrato: entradas `./images` y `./compatibility`, esta última igual a la que agregó
  el FRONT, para que `main` quede coherente.

Medido el 2026-11-24 desde Colombia, con una foto pública de 1,1 MB (`samples/people/bicycle.jpg` de la
cuenta demo de Cloudinary) y el mismo `Accept` que un navegador. Comparado contra el optimizador de Next
de la tienda en producción (Railway, EE. UU.):

| Tamaño | Cloudinary CDN (`cloudinaryImageUrl`) | Optimizador de Next (hoy) |
|---|---|---|
| Tarjeta, 640 px | 21 KB AVIF · 0,14 s (1.ª vez 0,30 s) | 29 KB WebP · 0,33 s (1.ª vez 1,70 s) |
| Ficha, 1200 px | 44 KB AVIF · 0,14 s (1.ª vez 0,30 s) | 74 KB WebP · 0,40 s (1.ª vez 0,78 s) |

Para el Chat FRONT:
- En `ProductThumb`, para fotos de Cloudinary, pasar `loader: cloudinaryLoader` a `getImageProps`
  (import desde `@tienda-celu/contracts/images`). Los demás links siguen con el optimizador de Next.
  `sizes`, `fill` y `preload` quedan igual: Next arma el `srcset` con `deviceSizes` y cada ancho sale del
  CDN.
- Con todas las fotos en Cloudinary, se puede dejar `images.remotePatterns` solo en `res.cloudinary.com`.
- Opcional: `<link rel="preconnect" href="https://res.cloudinary.com">` en el layout, para la primera foto.

## 0.11.0 — 2026-11-24 (Chat BACK) — retrocompatible

**Fotos de producto con Cloudinary** (API-08). El negocio crea una cuenta gratuita de Cloudinary. El panel
sube la foto a la API, la API la valida y la sube firmada (el secreto nunca llega al navegador), y devuelve
el link. El link se guarda en `images` del producto o de la variante con las rutas de siempre: sin cambios
en `Product`.

- **`POST /v1/admin/uploads/product-image`** (`adminEndpoints.uploadProductImage`, solo admin):
  multipart/form-data con `file`. Acepta **JPG, PNG o WEBP** (`ProductImageMime`, reconocidos por su
  contenido) de máximo **10 MB** (`PRODUCT_IMAGE_MAX_BYTES`). Responde 201 con `UploadedImage`
  (`url`, `width`, `height`, `bytes`).
  - 409 `CONFLICT` con `details.reason = "fotos_sin_configurar"` si la API no tiene `CLOUDINARY_URL`.
  - 400 si el archivo no es una foto, pesa más de 10 MB o falta `file`.
  - 500 si Cloudinary falla (el detalle queda en el log).
- **`GET /v1/admin/uploads/status`** (`adminEndpoints.uploadStatus`, admin y staff): `UploadStatus`, para
  mostrar u ocultar el botón de subir.
  - `productImages`: si se pueden subir fotos.
  - `reason?`: qué corregir, por ejemplo si `CLOUDINARY_URL` está mal escrita.
  - `verified?`: solo con **`?check=true`** ("Probar conexión"). Prueba las llaves contra Cloudinary
    (`GET /ping` de su Admin API) sin subir nada.
- API: `CLOUDINARY_URL` (`cloudinary://API_KEY:API_SECRET@CLOUD_NAME`; en Cloudinary, Settings → API
  Keys) y, opcional, `CLOUDINARY_FOLDER` (por defecto `tienda-celu/productos`). Vacía = no se suben fotos
  y se siguen aceptando links. Acepta los errores típicos al pegarla (con `CLOUDINARY_URL=` adelante o
  entre comillas). Si igual está mal (o trae los textos de ejemplo `<your_api_key>`), **la API no se
  cae**: las fotos quedan apagadas, se avisa al arrancar y `reason` explica qué corregir, sin mostrar el
  secreto. Los tests nunca usan la cuenta real.

Para el Chat FRONT:
- En el formulario de producto del panel: si `uploadStatus` dice `true`, botón "Subir foto" (cámara o
  galería). Achicar en el navegador, como con el comprobante, ayuda con los datos móviles. Luego
  `uploadProductImage` y agregar el `url` a `images`. Con `false`, solo links, y mostrar `reason` si llega.
- En "Más" del panel (admin), un botón "Probar conexión con Cloudinary" (`uploadStatus` con `check=true`).
- Las fotos se sirven desde `res.cloudinary.com`: permitir ese dominio en la optimización de imágenes de
  Next si hace falta.
- Si tu 0.10.1 (entrada `/compatibility`) se une después: va debajo de esta 0.11.0. La versión final del
  paquete es 0.11.0.

## 0.10.1 — 2026-11-23 (Chat FRONT) — retrocompatible

- Nueva entrada del paquete: **`@tienda-celu/contracts/compatibility`** (`src/compatibility.ts`, sin zod).
  La web usa `fitsPhoneModel` en el navegador (home, "Mi celu") sin cargar todo el contrato: importar
  cualquier valor de `@tienda-celu/contracts` mete zod (~38 KB) en el JavaScript de la página. Sin cambios
  en esquemas ni rutas.


## 0.10.0 — 2026-11-23 (Chat BACK) — retrocompatible

Revisión de UX de la tienda (`ux-revision-2026-11-23`, notas compartidas de los chats).

### Compatibilidad por conector (API-04)
Con "iPhone 14" elegido, la tienda ofrecía como compatible un cable USB-C a USB-C, que no entra en su
puerto Lightning. Pasaba porque los cargadores, audio y accesorios sin modelos listados eran "universales".

- **`Connector`**: `"lightning" | "usb_c" | "micro_usb"`.
- **`PhoneModel.connector`**, **`Product.connector`** y **`ProductSummary.connector`** (OPCIONALES).
- **Regla compartida `fitsPhoneModel(producto, modelo)`** (`src/compatibility.ts`, junto con
  `UNIVERSAL_CATEGORIES`). Un universal **con** conector solo le sirve a los modelos con ese conector.
  Un modelo **sin** conector conocido solo ve los universales que no dependen de uno. La lista explícita
  de modelos sigue mandando. La API aplica la misma regla en `?phoneModelId=` y en `?os=` (un universal
  Lightning no le aparece a Android). Un test comprueba, modelo por modelo, que la API y
  `fitsPhoneModel` dan lo mismo.
- Admin: `connector` en `AdminProductCreate/Update` (null = no depende de un conector) y en
  `AdminPhoneModelCreate/Update`. No se deduce de la marca: un Android económico puede ser micro USB.
- Búsqueda: el conector entra al texto de búsqueda ("cable lightning" encuentra un cable marcado así).
- Datos: migración `20261123100000_conector` (columnas opcionales, lo existente sigue igual). El seed
  marca los 16 modelos (iPhone 11–14 Lightning; iPhone 15–16 y Android USB-C), el cable USB-C a USB-C y
  el cargador 25W tipo C (cable C a C) como `usb_c`, y el cargador 20W de iPhone como `lightning`.

Para el Chat FRONT:
- Reemplazar `isCompatible` de `apps/web/src/lib/compat.ts` por `fitsPhoneModel` (home "Para tu
  iPhone…", relacionados de la ficha, mock). Necesita el modelo completo (con `connector`), que ya viene
  en `listPhoneModels`.
- En el panel, agregar un selector de conector al producto (cables, cargadores con cable, audífonos de
  cable) y al modelo de celular.

### Búsquedas sin resultados: sugerencias y registro (API-03)
- **`ProductListResponse.suggestions`** (OPCIONAL, hasta 8): solo cuando una búsqueda con `q` de 2 o
  más palabras no encuentra nada. Trae productos **disponibles** que tienen todas las palabras menos
  una, con los mismos filtros (solo se relaja el texto). "forro iphone 14" (no hay) → el iPhone 14, el
  cargador Lightning, forros de otros iPhone y el protector de cámara.
- **Registro "Lo que buscan y no tenemos"**: cada búsqueda sin resultados se agrupa por palabras
  normalizadas (con sinónimos: "funda iPhone 14" = "forro iphone 14"), categoría y modelo ("solo para mi
  celular"). Sin datos personales. Solo cuentan las búsquedas "puras" (texto, y si acaso categoría o
  modelo, en la página 1). Con precio, marca, condición, calidad, sistema o "solo disponibles", el cero
  puede venir del filtro. El conteo es aproximado, porque la web guarda resultados unos minutos.
  Migración `20261123110000_busquedas_sin_resultados`.
- Admin: **`GET /v1/admin/search-misses`** (`adminEndpoints.listSearchMisses`, admin y staff):
  `SearchMiss` (`query`, `example`, `category?`, `phoneModelId?`, `phoneModelName?`, `count`,
  `firstSearchedAt`, `lastSearchedAt`), más buscadas primero. Query `days` (1–365, 30 por defecto) y
  `limit` (1–200, 50 por defecto).
- ~~Límite conocido: "cargador samsung a05s" daba 0~~ → resuelto: la búsqueda entiende el modelo (ver la
  sección siguiente).

### La búsqueda entiende el modelo (API-03, sin cambio de esquema)
- Si `q` nombra un modelo (nombre o alias, como palabras seguidas) **y algo más**, también trae lo que
  le sirve a ese modelo con el resto de palabras, con la misma regla que el selector (`fitsPhoneModel`,
  conector incluido). Así aparecen universales cuyo texto no nombra el modelo:
  - "cargador samsung a05s": antes 0, ahora el cargador 25W tipo C, el cable C a C, el cargador de
    carro y el power bank.
  - "cable iphone 14": el cargador Lightning, y ya no el cable tipo C.
  - "audífonos para iphone 13": los audífonos Bluetooth.
- "iphone 13 pro", "galaxy s24 ultra", etc. **no** cuentan como el iPhone 13 o el S24. Las palabras pro,
  max, plus, ultra, mini, lite, fe, 5g, se, etc., justo después del nombre, indican otro modelo. Las
  sugerencias tampoco quitan esas palabras: "forro iphone 13 pro" no sugiere el forro del 13.
- Si `q` es solo el modelo ("iphone 13"), se sigue buscando como texto: el celular y lo que lo nombra,
  sin llenar la lista de universales.
- Registro: si escribió el modelo, la búsqueda se guarda como en el selector. "forro iphone 14" se guarda
  como `query: "forro"` con `phoneModelId` del iPhone 14, la misma fila que buscar "forro" con "Mi celu:
  iPhone 14". Solo cambian los comentarios de `SearchMiss.query` y `SearchMiss.phoneModelId`.

Para el Chat FRONT:
- En `/buscar`, cuando `total` es 0 y llegan `suggestions`, mostrar "Quizás te sirva" con esas
  tarjetas debajo del mensaje y el botón de WhatsApp.
- Panel: página "Lo que buscan y no tenemos" con `listSearchMisses` (texto, para qué celular, veces,
  última vez). Sirve para decidir qué traer.

### Agotados al final (API-03, sin cambio de contrato)
`GET /v1/products` deja lo agotado al final en cualquier orden. En relevancia, primero pesan las
palabras en el nombre (quien busca "iphone 13" lo sigue viendo aunque esté agotado), luego lo
disponible, luego los destacados. En precio y recientes, primero lo disponible y cada grupo en su orden.
En la home, un destacado agotado ya no ocupa los primeros lugares.

## 0.9.0 — 2026-11-23 (Chat BACK) — retrocompatible

**Home en 1 consulta** (API-03). Hoy `listCatalogForHome()` pide `GET /v1/products` y luego el detalle de
cada producto (25 llamadas con `pageSize=24`, 61 con 60) cada vez que se vence la caché.

- `compatibleModelIds` (y `phoneModelId`) **ya venían** en `ProductSummary` desde 0.2.0, y la API ya los
  llena. Pero no bastaban: la tarjeta (`toCard`) también usa las variantes, para el botón "+" (la más
  barata con stock) y el texto "Grado A · 89 % batería". La retoma también las usa (celulares con stock).
- **Nuevo `VariantSummary`**: `id`, `label`, `priceCop`, `compareAtPriceCop?`, `stock` y `condition`
  (mismos campos y significado que en `Variant`, sin `sku`, `attributes` ni `images`).
- **`ProductSummary.variants`** (OPCIONAL): variantes activas en versión liviana, en el mismo orden que en
  el detalle (`min(1)` cuando llega). La API las envía en `GET /v1/products` con la **misma consulta** de
  Prisma que ya traía variantes y compatibilidades: sin N+1. Un test fija que el número de consultas SQL
  no crece con la cantidad de productos.

Para el Chat FRONT: `listCatalogForHome` puede quedar en `listProducts({ pageSize })` y armar las tarjetas
con `summary.variants` + `summary.compatibleModelIds` (`defaultVariant` y `conditionLabel` solo leen
`variants`). Si `variants` no llega (API anterior), se pide el detalle como hoy. Lo mismo sirve para
`/buscar` (hoy pide el detalle de cada resultado), los relacionados de la ficha y los celulares de
`/retoma`. El mock debería llenar `variants` en sus resúmenes.

## 0.8.0 — 2026-11-22 (Chat BACK) — retrocompatible

**IP real del cliente** detrás de la web (bloqueante de producción de docs/DEPLOY-RAILWAY.md). Sin esto, en
Railway la API ve la IP del servidor de la web para todos y el límite de checkout/login sería de toda la tienda.

- `src/client-ip.ts`: encabezados `x-client-ip`, `x-client-ip-ts`, `x-client-ip-sig`, `signClientIp(ip, ts, secreto)`
  (HMAC-SHA256 de `"<ip>.<ts>"`, Web Crypto) y `clientIpHeaders(ip, secreto)`. Firma válida 60 s.
- API: usa esa IP para el rate limit (y para la sesión del panel) **solo** si la firma con `CLIENT_IP_SECRET` es
  válida, reciente y la IP es IPv4/IPv6; si no, la de la conexión. Un encabezado falso no cambia nada.

Para el Chat FRONT: en el servidor de la web (nunca en el navegador), en cada fetch a la API agregar
`await clientIpHeaders(ipDelCliente, process.env.CLIENT_IP_SECRET)` cuando el secreto exista. La IP sale de
**`X-Real-IP`** (la pone el edge de Railway) y, si falta, del **último** valor de `X-Forwarded-For`. Nunca del
primero: ese lo puede inventar el propio cliente.
`CLIENT_IP_SECRET` es el mismo valor en la web y en la API (variable compartida en Railway).

✅ **Web lista** (Chat FRONT, 4fa5040): envía la IP firmada en todas las llamadas sin caché (cotización, checkout,
comprobante, rastreo, retoma y panel); Railway con `CLIENT_IP_SECRET` compartido y volumen en `/data`
(`UPLOADS_DIR=/data/uploads`). En local, la lista blanca por defecto (127.0.0.1) deja exento al propio
computador; para probar el límite usa `RATE_LIMIT_ALLOWLIST=192.0.2.1`.

## 0.7.0 — 2026-11-22 (Chat FRONT, regla del negocio para la retoma; antes numerada 0.6.0) — retrocompatible

Nueva forma de calcular la retoma pedida por el negocio (BIZ-07). Todo lo nuevo es opcional.

- **Regla** (`src/tradein-pricing.ts`, compartida: la API y el front la importan para calcular igual):
  `priceTradeIn(precioNuevo, answers, rules)` y `DEFAULT_TRADE_IN_PRICING`.
  Partida = precio del teléfono NUEVO − 35 % (65 %). Cada respuesta resta **puntos porcentuales del
  precio nuevo**. Resultado ≤ 30 % → `no_comprable`; > 55 % → `comprable`; en medio → `revision_en_tienda`.
  No enciende → `revision_en_tienda`. También `isValidImei()` (15 dígitos + Luhn).
- **`TradeInAnswers`**: opcionales `opened` (¿lo han abierto?), `repairs` (`TradeInRepair[]`: pantalla,
  bateria, camara, placa, otra) y `partWarnings` (`TradeInPartWarning[]`: avisos de pieza no original).
- **`TradeInQuote`**: opcionales `newPriceCop`, `percentOfNew` y `verdict` (`TradeInVerdict`).
- **`TradeInSettings.pricing`** opcional (`TradeInPricingRules`): descuento sobre el nuevo, umbrales 30/55,
  puntos de pantalla, carcasa, tramos de batería, abierto, reparaciones, avisos, biometría, cámaras, caja,
  cargador. Si está, la calculadora usa la regla nueva.
- **`TradeInPriceRow.storages[].newPriceCop`** y en `TradeInPriceUpdate`: precio nuevo de referencia por
  modelo y capacidad (el negocio lo pone en el panel; si la tienda vende ese modelo nuevo, la API puede
  tomar el del catálogo).
- **IMEI**: `ImeiCheckStatus` (pendiente, sin_reporte, reportado). `AdminTradeInRequest.imeiCheck`
  { status, checkedAt, checkedBy } y `AdminTradeInUpdate.imeiCheck`. Se consulta a mano en
  https://www.imeicolombia.com.co/ (no tiene API y pide verificación). "reportado" → la solicitud pasa a
  `rechazada`. `AdminTradeInRequest.verdict` / `.percentOfNew` opcionales.

Para el Chat BACK: usar `priceTradeIn` en `apps/api/src/modules/tradein` cuando `settings.pricing` exista
(sembrar `DEFAULT_TRADE_IN_PRICING`), guardar `newPriceCop`, `verdict`, `percentOfNew` e `imeiCheck`,
devolver los campos nuevos y rechazar con IMEI reportado. El front ya lo usa en el mock.

✅ **Implementado en la API** (Chat BACK, feat/back): la calculadora usa `priceTradeIn` cuando hay
`settings.pricing` (sembrada por defecto) y precio nuevo de referencia (tabla `newPriceCop` o, si falta, el
celular nuevo más barato de ese modelo y capacidad en el catálogo); si no, la calculadora anterior. La
solicitud guarda `verdict`, `percentOfNew` y `newPriceCop`; el IMEI se valida con Luhn (`isValidImei`);
`imeiCheck` se registra con quién y cuándo; "reportado" pasa a `rechazada`. Regla extra de protección:
no se puede marcar `completada` sin `imeiCheck = sin_reporte` (409).

## 0.6.0 — 2026-11-22 (Chat FRONT, propuesta para el BACK; antes numerada 0.5.0) — retrocompatible

Comprobante de pago por transferencia (WEB-14). Solo agrega rutas y campos opcionales.

- **Nueva ruta pública** `endpoints.uploadPaymentProof`: `POST /v1/orders/:code/payment-proof`,
  `multipart/form-data` con `file` (jpeg/png/webp/pdf, máx. 5 MB: `PaymentProofMime`,
  `PAYMENT_PROOF_MAX_BYTES`) + `whatsapp` (el del pedido) + `note` opcional (`PaymentProofFields`).
  Responde `PaymentProofReceipt` { code, status, receivedAt }. Si el pedido estaba `pendiente` pasa a
  `pago_en_revision` (nota en el historial: "Recibimos tu comprobante; lo estamos revisando."). Se puede
  volver a subir mientras esté en `pago_en_revision` (reemplaza al anterior).
  Errores: 404 si el código no existe **o** el WhatsApp no coincide (mismo error), 409 si no es por
  transferencia o el estado no es pendiente/pago_en_revision, 400 por tipo o tamaño, 429 por abuso.
- **`OrderTracking`**: opcionales `paymentMethod` y `hasPaymentProof` (para mostrar "subir comprobante").
- **Admin**: `AdminOrder.paymentProof` opcional (`PaymentProofInfo`: contentType, sizeBytes, uploadedAt,
  note) y `adminEndpoints.getPaymentProof`: `GET /v1/admin/orders/:code/payment-proof` responde el archivo
  con su Content-Type (solo con sesión del panel; 404 si no hay).
- El comprobante tiene datos personales y financieros: no debe quedar en una URL pública.

Para el Chat BACK: implementar las dos rutas y guardar el archivo (disco local en desarrollo; Cloudinary
privado o S3 cuando exista, API-08). El front ya lo usa (mock listo).

✅ **Implementado en la API** (Chat BACK, feat/back): `POST /v1/orders/:code/payment-proof` responde **201**;
el tipo se valida por el contenido real del archivo (no por el Content-Type del navegador); archivo en una
carpeta privada (`UPLOADS_DIR`); subir otro reemplaza y borra el anterior. `GET /v1/admin/orders/:code/payment-proof`
lo entrega solo con sesión, en línea y con `cache-control: no-store`.

## 0.5.0 — 2026-11-22 (Chat BACK) — retrocompatible

Pagos en línea con **Wompi** (tarjeta, PSE, Nequi, Bancolombia) usando su Web Checkout.

- **`paymentEndpoints`** (`src/payments.ts`): `POST /v1/payments/wompi/events` (URL de eventos para el
  dashboard de Wompi; valida la firma), `POST /v1/payments/wompi/verify` (`{ transactionId }` → `OrderTracking`,
  para la página a la que vuelve el cliente) y `POST /v1/orders/:code/payment` (`{ whatsapp }` → nuevo link si el
  pago fue rechazado). Esquemas: `WompiEvent`, `WompiVerifyRequest`, `RetryPaymentRequest`.
- **Pedidos** (`orders.ts`): `PaymentStatus` y `PaymentSummary`; campo opcional `payment` en `Order` y
  `OrderTracking` (estado del último intento, medio y plazo para pagar).
- **Tienda**: `StoreInfo.paymentMethods` opcional — "wompi" aparece solo cuando hay llaves configuradas.
- Comportamiento: `POST /v1/checkout` con `paymentMethod: "wompi"` responde `payment.redirectUrl` (link firmado
  a checkout.wompi.co). Wompi devuelve al cliente a `<PUBLIC_WEB_URL>/pedido/<código>?id=<transacción>`.
  Si no paga en `WOMPI_ORDER_TTL_MINUTES` (60), el pedido se cancela solo y se libera el stock.

Para el Chat FRONT (WEB-09/12): mostrar "Tarjeta, PSE o Nequi (Wompi)" cuando `paymentMethods` lo incluya,
redirigir a `payment.redirectUrl`, en `/pedido/[código]` llamar a verify si llega `?id=`, y mostrar
"Reintentar pago" cuando `payment.status` sea DECLINED / VOIDED / ERROR.

## 0.4.0 — 2026-11-22 (Chat BACK) — retrocompatible

- **Empleados del panel** (`adminEndpoints`): `GET/POST /v1/admin/users` y `PATCH /v1/admin/users/:id`
  (solo admin: crear, cambiar nombre o rol, desactivar, desbloquear, restablecer clave) y
  `POST /v1/admin/auth/password` (cada usuario cambia su clave; cierra sus otras sesiones).
  Esquemas: `StaffAccount`, `StaffListResponse`, `StaffCreate`, `StaffUpdate`, `ChangeOwnPassword`,
  `StaffPassword` (mínimo 10 caracteres). Siempre queda al menos un admin activo (409 si no).
- Comportamiento: las rutas `/v1/admin/*` ahora verifican la sesión **antes** de validar el cuerpo
  (401/403 en vez de 400 para quien no tiene permiso).

Para el Chat FRONT: pantalla "Equipo" del panel (WEB-13) y "Cambiar mi clave".

## 0.3.0 — 2026-11-22 (Chat BACK) — retrocompatible

Pedido del usuario: filtro Android / iPhone, retoma (recibir el celular del cliente como parte de pago)
con formulario y calculadora, valoración en línea o en la tienda, y domicilio o recoger en tienda.
Todo lo nuevo es opcional: el front actual compila y funciona sin cambios (verificado con su typecheck).

- **Catálogo**: `OperatingSystem` (`ios` | `android`); `PhoneModel.os` opcional; `ProductListQuery.os`
  (celulares de ese sistema + accesorios compatibles con algún modelo de ese sistema + universales);
  `AdminPhoneModelCreate/Update.os` (si no llega se deduce de la marca).
- **Pedidos**: `FulfillmentMethod` (`domicilio` | `recoger_en_tienda`). Opcionales
  `CartQuoteRequest.fulfillmentMethod` y `.tradeInCode`, `CheckoutRequest.fulfillmentMethod` y `.tradeInCode`,
  `Order.fulfillmentMethod` y `.tradeInCode`, `OrderTracking.fulfillmentMethod`.
  Con `recoger_en_tienda` el envío es $0 y la API guarda como `shipping` la dirección de la tienda
  (ignora la que llegue): por eso `shipping` sigue siendo obligatorio y no se rompe nada. En el rastreo,
  "enviado" se muestra como "listo para recoger".
- **Retoma (`src/tradein.ts`)**: `tradeInEndpoints` con `GET /v1/store`, `GET /v1/trade-in/models`,
  `POST /v1/trade-in/quote` (calculadora + diferencia a pagar), `POST /v1/trade-in/requests` (formulario,
  código `RT-XXXXXX`), `GET /v1/trade-in/requests/:code` (estado sin datos personales),
  `POST /v1/trade-in/requests/:code/decision` (el cliente acepta o rechaza la oferta con su WhatsApp) y el
  panel `/v1/admin/trade-in/*` (solicitudes, oferta final, tabla de valores y reglas). Esquemas:
  `TradeInAnswers`, `TradeInQuote(Request)`, `TradeInCreateRequest/Response`, `TradeInRequestView`,
  `TradeInDecisionRequest`, `StoreInfo`, `TradeInSettings`, `TradeInPriceRow/Update`,
  `AdminTradeInRequest/Summary/Update/ListQuery`, enums de estado, modo de valoración y entrega del equipo.
- Una retoma con oferta **aceptada** se descuenta en la cotización y el checkout (`tradeInCode`), una sola
  vez, solo con el mismo WhatsApp que la solicitó. Si el pedido se cancela, la retoma queda libre otra vez.

Para el Chat FRONT: WEB-19 (filtro Android / iPhone), WEB-20 (página /retoma: formulario + calculadora),
WEB-21 (checkout: domicilio o recoger + código de retoma) y la parte de retomas del panel (WEB-13).

## Propuestas: estado

- ✅ **Compatibilidad en `ProductSummary`** (Front → Back): aplicada en 0.2.0; variantes livianas en 0.9.0.
- ✅ **Sinónimos de búsqueda** (funda/estuche/carcasa→forro, mica/protector→vidrio, mando→control,
  play→ps, usado/segunda→reacondicionado, sin tildes, por nombres de modelos compatibles): aplicados en
  la API (`apps/api/src/modules/catalog/search.ts`), los mismos del mock del front.
- ⏳ **Envío por zonas** (API-13): hoy regla provisional configurable (`SHIPPING_FLAT_COP` /
  `FREE_SHIPPING_FROM_COP` = 12.000 / 200.000) hasta que el negocio confirme montos. La API devuelve
  el valor en `CartQuote.shippingCop`.

## 0.18.0 — 2026-12-02 (API-13: domicilios por zona)

Retrocompatible (todo opcional). Solo envíos locales: no hay envío nacional.

- `ShippingZoneId` = `pereira` ($5.000, Pereira perímetro urbano y Cuba) | `dosquebradas` ($10.000, Dosquebradas y
  Parque Industrial) | `cercanias` ($15.000, Galicia, Cerritos y Santa Rosa). `ShippingZone` = `{ id, name, priceCop }`.
- `ShippingAddress.zone?` y `CartQuoteRequest.zone?`. Sin zona, la API la deduce de `city`; en el checkout, una ciudad
  fuera de las zonas responde 400, y en la cotización sale un aviso.
- `StoreInfo.shippingZones?` trae la lista con nombres y precios; `shipping.flatCop` ahora es el domicilio más barato.
  Sigue el domicilio gratis desde `freeFromCop` (env `FREE_SHIPPING_FROM_COP`); `SHIPPING_FLAT_COP` ya no se usa.
- **Front:** en el checkout, un selector de zona con `StoreInfo.shippingZones`, enviando `shipping.zone`.
