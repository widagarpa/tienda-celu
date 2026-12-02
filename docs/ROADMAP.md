# Roadmap — Tienda Celu

> Espejo del **Feature Map** de Notion ("Tienda Celu — Hub del proyecto"). Al terminar una feature,
> cambia su Estado aquí **y** en Notion. Estados: `Por hacer` · `En progreso` · `Bloqueado` · `Listo`.
> Orden de trabajo: Fase (MVP → V1 → V2) y luego Prioridad (P0 → P1 → P2).

## INFRA

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| INFRA-01 | Repo git monorepo + ramas por chat + docker-compose Postgres | MVP | P0 | Listo | Front | Nuevo |
| INFRA-02 | packages/contracts: esquemas zod compartidos (Producto/Carrito/Pedido/Chat) | MVP | P0 | Listo | Front | Nuevo |

> INFRA-01: repo, ramas y docker-compose listos; Postgres verificado (migraciones, seed y 64 tests de integración). Ramas del front y del back unidas en `main` el 2026-11-21.
| INFRA-03 | Deploy en Railway (base, API y web) + dominio | V1 | P1 | En progreso | Back | INFRA-01 |
> INFRA-03: todo en Railway (`.railway/railway.ts`, guía en `docs/DEPLOY-RAILWAY.md`). La web llama a la API por la red privada (`API_INTERNAL_URL`; al compilar usa el dominio público). Cuenta y proyecto creados (región iad, volumen de comprobantes de 500 MB). IP real del cliente firmada web → API para el rate limit, y tiempo límite en las llamadas. Secretos ya creados en el panel (lista en `.railway/railway.ts`). **Despliegue con `railway up`** desde una copia limpia de `main` (guía §5): el 2026-11-24 quedó `main` a6b31b1 en producción (API 3960273f, ya con `CLOUDINARY_URL` aplicada; web fa118fae), el 2026-11-25 la API pasó a `main` 2f07ed0 (deploy b664f0a6), y el 2026-12-01 la API y la web pasaron a `main` fdd1c26 con el contrato 0.14.0 (web 62f70769). `CLOUDINARY_URL` va como `preserve()` en `railway.ts` (sin eso, `config apply` la borraba); `railway config plan` dice "already up to date". El 2026-12-01: API desde `main` 59eadf1 (deploy a5713dbb, API-14) y web desde `main` 694074c (deploy a8967899: ajustes legales, modelos de celular en el panel y subcategorías); luego web desde `main` a6220a3 (WEB-06: galería de fotos y fotos por variante). El 2026-12-02: web desde `main` a16d1d2 (deploy 38fa55ea: marca Tienda Celu Pereira, Wompi en el checkout, texto nuevo del pie y pulido de interfaz). Desde el 2026-11-25 lo lleva el chat BACK. Falta: **subir el código a GitHub** (`main` en GitHub sigue en el 21-nov), conectar `source: github(...)` en `railway.ts`, seed de producción solo con admin, plan Hobby y dominio (BIZ-01).
| INFRA-04 | Monitoreo de errores (Sentry) | V2 | P2 | Por hacer | Back | INFRA-08 |

## FRONT

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| WEB-01 | Setup Next.js + TS + Tailwind + shadcn/ui mobile-first + PWA | MVP | P0 | Listo | Front | CORE-05 |
| WEB-02 | Design system: marca / colores / tipografía / tema claro-oscuro | MVP | P0 | Listo | Front | CORE-13 / STORE-24 |
| WEB-03 | Home: hero / categorías / destacados / ofertas | MVP | P0 | Listo | Front | Nuevo |
| WEB-04 | Catálogo con filtros (categoría / marca / condición / calidad / precio) | MVP | P0 | Listo | Front | STORE-01 |
| WEB-05 | Selector "¿Cuál es tu celular?" → solo accesorios compatibles | MVP | P0 | Listo | Front | Nuevo |
| WEB-06 | Ficha de producto: galería / variantes / grado y batería (usados) / garantía | MVP | P0 | Listo | Front | STORE-13 / STORE-30 |
| WEB-07 | Búsqueda con sugerencias | MVP | P1 | Listo | Front | STORE-02 |
| WEB-08 | Carrito persistente + mini-carrito | MVP | P0 | Listo | Front | STORE-03 |
| WEB-09 | Checkout móvil 1 página (WhatsApp obligatorio / email opcional) | MVP | P0 | Listo | Front | STORE-04 / STORE-05 |
| WEB-10 | Botón "Pedir por WhatsApp" con carrito prellenado | MVP | P0 | Listo | Front | WEB-07 |
| WEB-11 | Widget de chatbot (UI flotante + streaming) | MVP | P1 | Por hacer | Front | WEB-06 |
| WEB-12 | Rastreo de pedido por código | MVP | P1 | Listo | Front | STORE-08 |
| WEB-13 | Panel admin (UI): productos / stock / pedidos | MVP | P1 | Listo | Front | ADMIN-02/03/04 |
| WEB-14 | Subir comprobante de pago (Nequi / Bre-B) | V1 | P1 | Listo | Front | STORE-16 |
| WEB-15 | Favoritos | V1 | P2 | Por hacer | Front | STORE-10 |
| WEB-16 | SEO: metadatos / Open Graph / JSON-LD Product | V1 | P1 | Listo | Front | MKT-03 |
| WEB-17 | Comparador de celulares | V2 | P2 | Por hacer | Front | Nuevo |
| WEB-18 | Reseñas de producto | V2 | P2 | Por hacer | Front | STORE-09 |
| WEB-19 | Filtro "Android / iPhone" en catálogo y selector | V1 | P1 | Listo | Front | Nuevo |
| WEB-20 | Retoma: página con formulario + calculadora (valor y diferencia a pagar) + seguimiento RT- | V1 | P1 | Listo | Front | Nuevo |
| WEB-21 | Checkout: domicilio o recoger en tienda + aplicar código de retoma | V1 | P1 | Listo | Front | Nuevo |

Notas del FRONT:

- **WEB-01:** Next.js 16 + Tailwind 4 + shadcn/ui (base-nova) + manifest PWA instalable con íconos PNG (Android, "maskable" y iPhone). Encabezados de seguridad en `next.config.ts` (nosniff, anti-clickjacking, Permissions-Policy, HSTS). El service worker (modo offline) queda para V1.
- **WEB-02:** elegido **Vitrina** (2026-11-21). Tokens en `apps/web/src/app/globals.css`, claro/oscuro según el sistema, fuente Plus Jakarta Sans. **2026-12-01: marca nueva "Tienda Celu Pereira"** (logo de Daniela vía MARKETING): logo átomo en `public/brand/`, íconos de app y favicon desde el átomo, primario azul petróleo `#04425b`, naranja de marca `--cta` `#e75b29` (botón de comprar) y `--price` `#c4481a` (precios en texto, legible en letra pequeña); fondo blanco, tarjetas sin borde (foto, nombre, precio naranja), portada con más aire. Pendiente: versión SVG/transparente del logo para el tema oscuro y el favicon. 2026-12-01: pulido aprobado por el usuario: respeta "menos movimiento" del sistema, toque sin espera (`touch-action`), títulos balanceados, transiciones explícitas y enlace "Saltar al contenido". 2026-12-02: por decisión del usuario la tienda dice "usado" en vez de "reacondicionado" (banner, filtros, fichas, garantía, términos, panel); el valor interno `reacondicionado` del contrato y de `?condicion=` no cambia. 2026-12-02 (seguridad B5): `shadcn` pasa a devDependencies y `cross-spawn` a 7.1.2; `npm audit` queda sin críticos (los 4 altos son de Prisma, del BACK).
- **WEB-03:** home con buscador, banner, sellos de confianza, "¿Cuál es tu celular?", categorías y productos. "Lo más pedido" son los 24 primeros; con un modelo o una categoría la lista la arma la API con todo el catálogo (`/api/productos`), y las categorías salen de todo el catálogo (2026-11-25). Garantía en la portada y en `/garantia` según la decisión del 2026-11-25: 12 meses lo nuevo, 6 lo usado y el CPO (`WARRANTY_MONTHS`). 2026-12-01: el botón de WhatsApp se esconde al bajar (vuelve al subir) para no tapar los "+" a 375 px.
- **WEB-04:** `/buscar` con filtros en la URL (modelo, categoría, estado, calidad, marca, precio, disponibles), orden, chips de filtros activos, panel inferior en celular y lateral en escritorio, paginación y estado vacío con WhatsApp. Capa de datos en `apps/web/src/lib/api` (mock o API real con `NEXT_PUBLIC_USE_MOCKS`). Desde el contrato 0.9.0 las tarjetas salen del resumen con sus variantes (una llamada a la API, antes una por producto); con 0.10.0, si una búsqueda no encuentra nada se muestra "Quizás te sirva". Marcas y sugerencias salen de todo el catálogo (`listAllProducts` recorre las páginas de 60; 2026-11-25), igual que el sitemap. Categorías del contrato 0.14.0 (Tablets, Computadores, Relojes y bandas, Movilidad eléctrica, Más tecnología) con nombre e ícono; la web compila con 0.13.0 y 0.14.0: la tienda ofrece las categorías que tienen productos (`categoriesIn`) y el panel las que acepta el contrato (`contractCategories`). Subcategorías (2026-12-01): con una categoría elegida, /buscar ofrece el filtro "Tipo" con sus subcategorías que tienen productos (`?subcategoria=`), y la ficha la muestra junto a la categoría.
- **WEB-05:** el selector filtra y se recuerda (`useMyPhoneModel`), y `/buscar` sugiere "Solo para mi …". `/mi-celu`: elegir modelo (búsqueda por alias, agrupado por marca) y ver forros, vidrios y cargadores compatibles por categoría, 4 por sección con "Ver los N". Compatibilidad con la regla compartida `fitsPhoneModel` del contrato (0.10.0, por conector: un cable USB-C no le sale a un iPhone 14). Desde 2026-11-25 la aplica la API: la home y Mi celu piden a `GET /api/productos?modelo=&categoria=&limite=` (ruta del servidor de Next) en vez de filtrar en el navegador los primeros productos.
- **WEB-06:** `/p/[slug]` con variantes, grado explicado, batería, garantía, compatibilidad y accesorios sugeridos. Si el producto tiene foto real, ficha, tarjetas y panel la muestran en WebP del ancho justo (`getImageProps`, sin JavaScript extra); si no hay foto o el link se rompe, queda el ícono de la categoría. Relacionados pedidos a la API (2026-11-25): a un celular con modelo, accesorios que le sirven (uno por categoría, primero forros y vidrios, y lo de su modelo, su marca o genérico); a uno agotado o sin modelo, otros celulares disponibles de su marca; a un accesorio, más de su categoría. Galería (2026-12-01): varias fotos que se pasan con el dedo en el celular, con miniaturas, contador y flechas en el computador; al elegir una variante con fotos propias (la unidad reacondicionada o un color) se ven las suyas, si no, las del producto. 2026-12-01: en el celular, al pasar el botón principal aparece una barra fija con precio y "Agregar al carrito", encima de la barra de abajo. 2026-12-02 (seguridad B3): el optimizador de fotos solo acepta `res.cloudinary.com`; un link pegado de otro sitio se muestra sin optimizar.
- **WEB-20:** la retoma ofrece todos los celulares con stock para llevarse (antes, solo los de los primeros 60 productos), agrupados por marca (2026-11-25).
- **WEB-07:** buscador con "lo más buscado", sugerencias de modelos/productos, teclado (↑ ↓ Enter Esc). Sinónimos en el mock (funda/estuche→forro, mica→vidrio, usado→reacondicionado, play→ps).
- **WEB-08:** carrito en el navegador + contador en header y barra inferior + página con precios del servidor, avisos de stock y envío gratis desde $200.000 (regla provisional).
- **WEB-09:** `/checkout` en 1 página (datos, envío, pago) con la validación del contrato (se descarga aparte, no frena la carga), datos recordados, borrador en la pestaña (si abre las políticas o recarga, no pierde lo escrito), confirmación con código TC-XXXXXX, instrucciones de pago y aviso por WhatsApp. Activos: contraentrega y transferencia; tarjeta/PSE con la pasarela (API-11 / BIZ-05). En modo mock los pedidos viven en memoria. Antes de confirmar muestra el plazo de entrega (Ley 2439 de 2024: en Pereira el mismo día o el siguiente día hábil, resto del país de 2 a 5 días hábiles, los mismos de `/envios`) y, con transferencia, las 24 horas para enviar el comprobante (2026-12-01). **Wompi en la web (2026-12-01, API-11):** el checkout toma los medios de `paymentMethods` de GET /v1/store (sin el campo: contraentrega y transferencia); con Wompi crea el pedido y lleva al cliente a pagar ("Ir a pagar"). En `/pedido/<código>?id=` la web pide `wompi/verify` y muestra pago aprobado, en proceso o rechazado; si falló o no pagó, "Intentar de nuevo" / "Pagar ahora" con el WhatsApp del pedido (`POST /v1/orders/:code/payment`). Falta probarlo con las llaves Sandbox. 2026-12-02: compra de prueba en Sandbox aprobada de punta a punta (TC-EVRPJA, "¡Pago aprobado!" al volver). Wompi rechaza (403) un redirect a localhost/127.0.0.1; en local se prueba con `http://tienda.localhost:3010`.
- **WEB-12:** `/pedido` (escribir código, acepta "tc 9m4hhw") y `/pedido/[código]` con línea de tiempo (recibido → pago → en camino → entregado, o cancelado), hora de Bogotá, productos y total, sin datos personales. Enlazado desde la confirmación y el footer. "Pedir por WhatsApp" arma el pedido completo con totales. Falta el número real de la tienda (BIZ-04).
- **WEB-13:** `/admin` hecho para el celular (barra inferior: Inicio, Pedidos, Productos, Retomas, Más). Sesión en cookie httpOnly (el token nunca llega al JavaScript del navegador). Inicio con lo urgente (pagos por revisar, por despachar, retomas nuevas, pocas unidades). Pedidos: buscar, filtrar, detalle y cambio de estado con nota. Productos: crear con variantes, editar datos, precios, oferta, condición, IMEI, fotos por link y celulares compatibles; ajustar stock con motivo y ver movimientos. Inventario con alerta de pocas unidades. Retomas: solicitudes, oferta final, estados y tabla de precios. Equipo (solo admin): crear, rol, restablecer clave, quitar acceso, desbloquear. Mi cuenta: cambiar clave. El rol "staff" solo ve y ajusta stock (no edita productos ni precios). Necesita la API real (`NEXT_PUBLIC_USE_MOCKS=false`). Fotos: subirlas desde el celular (cámara o galería) a Cloudinary por la API, achicadas en el navegador, con miniaturas y portada; o pegar links. En Más (admin), "Probar conexión" con Cloudinary. La tienda pide las fotos de Cloudinary directo a su CDN (`cloudinaryLoader` en `ProductThumb`). Conector en productos (cargadores, audio, accesorios) y "Lo que buscan y no tenemos" (búsquedas sin resultados, 7/30/90 días) en Más. Mensaje de WhatsApp al cliente según el estado del pedido (con guía en "Enviado"), contraentrega en "por despachar" y SKU automático (2026-11-24). Modelos de celular en Más (solo admin, 2026-12-01): lista por marca con sistema, conector, año y alias, aviso de los que no tienen conector, y crear/editar (el sistema puede salir de la marca; editar no cambia la dirección `/buscar?modelo=`). Subcategoría en el formulario de producto (las opciones cambian con la categoría) y en la lista de productos; garantía por defecto 6 meses para celulares y 12 para lo demás (2026-12-01). Fotos propias por variante (subir o pegar links) al crear el producto, al agregar una variante y al editarla, con el aviso "N fotos propias" en la lista (2026-12-01).
- **WEB-16:** título y descripción por página (producto con precio "desde" y garantía), URL canónica, vista previa al compartir (imagen de la tienda y una por producto con nombre, precio y condición), `/sitemap.xml` (páginas, categorías y productos), `/robots.txt` (fuera: panel, carrito, checkout, estados de pedido y retoma), datos estructurados Product (precio COP, disponibilidad, nuevo/reacondicionado) y MobilePhoneStore (Pereira). Redes en el footer. Variables: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_INSTAGRAM_URL` (+ Facebook/TikTok), `GOOGLE_SITE_VERIFICATION`. Falta el dominio real (BIZ-01) para dar de alta en Search Console.
- **WEB-14 (bloqueado por el back):** front listo y probado con el mock: botón "Subir el comprobante aquí" en la confirmación, formulario en `/pedido/[código]` (foto o PDF hasta 5 MB, se reduce en el celular, pide el WhatsApp del pedido), y en el panel la tarjeta "Comprobante de pago" que lo abre por `/admin/comprobante/[código]` (sin URL pública). Contrato 0.5.0 propuesto: falta que la API implemente `POST /v1/orders/:code/payment-proof`, `GET /v1/admin/orders/:code/payment-proof` y los campos `paymentMethod` / `hasPaymentProof` del rastreo.
- **Retoma 0.6.0 (regla del negocio, BIZ-07):** la calculadora parte del precio del teléfono NUEVO − 35 % (65 %) y resta puntos por pantalla, carcasa, batería (tramos), si lo han abierto, reparaciones, avisos de pieza no original, Face ID/huella, cámaras, caja y cargador. ≤ 30 % no se compra, > 55 % se compra, en medio se revisa en la tienda. Regla compartida en `packages/contracts/src/tradein-pricing.ts` (la usa el mock; falta que la API la use). IMEI obligatorio y validado; en el panel se revisa en IMEI Colombia y se marca "sin reporte"/"reportado". Panel: precio nuevo por capacidad en Precios y página Reglas para ajustar los puntos.
- **BIZ-03 (borrador):** `/garantia`, `/envios`, `/cambios-y-devoluciones`, `/terminos`, `/privacidad`. Falta que el negocio revise el texto y configure `NEXT_PUBLIC_STORE_LEGAL_NAME` y `NEXT_PUBLIC_STORE_EMAIL`. Ajustes legales (2026-12-01): con el retracto devolvemos el dinero en máximo 15 días calendario (Ley 2439 de 2024); los pedidos sin pagar se cancelan solos, transferencia sin comprobante a las 24 h y contraentrega sin despachar a las 48 h (API-14, `ORDER_HOLD_HOURS`); enlace a la SIC en el pie de todas las páginas, en Términos y en Tratamiento de datos (Ley 1480, art. 50). Pendiente aparte: canal de PQR con número de radicado y seguimiento (Ley 2439, art. 4, literal g).

## BACK

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| API-01 | Setup Fastify + Prisma + Postgres (Docker) + healthcheck | MVP | P0 | Listo | Back | xmax-payments |
| API-02 | Modelo de datos: Producto / Variante / ModeloCelular / Compatibilidad / Condición | MVP | P0 | Listo | Back | Nuevo |
| API-03 | Endpoints catálogo: listar / filtrar / detalle / búsqueda | MVP | P0 | Listo | Back | STORE-01/02 |
| API-04 | Endpoint compatibilidad: accesorios por modelo de celular | MVP | P0 | Listo | Back | Nuevo |
| API-05 | Checkout: crear pedido + validación de stock atómica | MVP | P0 | Listo | Back | STORE-07 |
| API-06 | Pedidos: estados + código de rastreo | MVP | P0 | Listo | Back | STORE-08 |
| API-07 | Auth admin/staff con bloqueo por intentos | MVP | P1 | Listo | Back | AUTH-01/05 |
| API-08 | CRUD admin productos + imágenes (Cloudinary) + import CSV | MVP | P1 | En progreso | Back | ADMIN-02/11 |
| API-09 | Inventario: alertas de stock bajo + IMEI/serial para usados | MVP | P1 | Listo | Back | ADMIN-03 |
| API-10 | Seed de catálogo inicial | MVP | P0 | Listo | Back | seed_template.py |
| API-11 | Pagos: Wompi / Mercado Pago + transferencia con comprobante + contraentrega | V1 | P1 | En progreso | Back | PAY-05 / STORE-16 |
| API-12 | Cupones | V1 | P2 | Por hacer | Back | STORE-06 |
| API-13 | Envíos por zonas | V1 | P1 | Bloqueado | Back | STORE-18 |
| API-14 | Rate limiting + headers de seguridad | MVP | P1 | Listo | Back | CORE-07/08 |
| API-15 | Filtro por sistema operativo (Android / iOS) | V1 | P1 | Listo | Back | Nuevo |
| API-16 | Retoma: calculadora, formulario, oferta final, descuento en checkout y panel | V1 | P1 | Listo | Back | Nuevo |
| API-17 | Entrega: domicilio o recoger en tienda + datos de la tienda | V1 | P1 | Listo | Back | Nuevo |
| API-18 | Gestión de empleados del panel (crear, rol, desactivar, desbloquear, clave) | MVP | P1 | Listo | Back | AUTH-01 |

> API-03 (velocidad, 2026-11-23): `GET /v1/products` trae en el resumen las variantes livianas (contrato 0.9.0) además de `compatibleModelIds` (0.2.0). Así la home, `/buscar`, los relacionados de la ficha y `/retoma` pueden armar las tarjetas con **1 llamada** en vez de 25–61 (falta que el front lo use). El listado hace 4 consultas SQL fijas, sin importar cuántos productos haya (test sin N+1). Además (API-01), la API escucha en `::` por defecto: en Windows `localhost` conecta en ~2 ms (antes ~200 ms).
> API-03 (UX, 2026-11-23): los agotados van al final en cualquier orden (en relevancia manda el nombre buscado). Si una búsqueda no encuentra nada, `suggestions` trae "Quizás te sirva". Además hay un registro "Lo que buscan y no tenemos" en `GET /v1/admin/search-misses` (contrato 0.10.0). La búsqueda entiende el modelo: "cargador a05s" trae lo que le sirve al A05s, y "iphone 13 pro" no se confunde con el 13. Falta: las pantallas en la web.
> API-04 (UX, 2026-11-23): compatibilidad por conector (Lightning / USB-C / micro USB): un cable tipo C ya no le sale al iPhone 14. La regla compartida `fitsPhoneModel` está en el contrato 0.10.0. Falta: que la web la use en la home y en los relacionados, y el campo conector en el panel.
> API-08: CRUD de productos/variantes/compatibilidad/modelos con imágenes por URL listo. **Fotos con Cloudinary listas en la API** (contrato 0.11.0, 2026-11-24): `POST /v1/admin/uploads/product-image` sube y devuelve el link. **Fotos rápidas** (contrato 0.12.0): se guardan en máximo 1600 px, y `cloudinaryImageUrl` / `cloudinaryLoader` piden cada tamaño en AVIF/WebP desde el CDN. Medido: una tarjeta pesa 21 KB y carga en 0,14 s, frente a 29 KB y 0,33 s del optimizador de Next (1.ª vez: 0,3 s vs 1,7 s). **SKU automático** y filtro "por despachar" (contrato 0.13.0, en `feat/back`). En producción desde el 2026-11-24 (API 3960273f, con `CLOUDINARY_URL` aplicada); falta que el usuario pruebe "Probar conexión" y una foto en el panel. Desde el 2026-11-25 (b664f0a6) también acepta las llaves pegadas entre `< >`. Falta: el import CSV. El botón "Subir foto" y el `loader` en `ProductThumb` ya están en `feat/front`.
> API-15 (2026-11-25): un celular sin modelo asociado (así llega el catálogo real, cargado por el panel) toma el sistema de su marca: Apple → iPhone, el resto → Android. Con el catálogo real en local, "iPhone" pasó de 6 a 17 celulares y "Android" de 9 a 90. En producción desde el 2026-11-25 (deploy b664f0a6). Con el contrato 0.14.0 (en producción desde el 2026-12-01) los teléfonos básicos (subcategoría `telefonos-basicos`) quedan fuera del filtro; falta que el CATÁLOGO se la ponga al Nokia 6300 4G y al Alcatel 1041.
> API-02/03 (contrato 0.14.0, 2026-11-25; en producción desde el 2026-12-01): categorías `tablets`, `computadores`, `relojes`, `movilidad` y `otros`, y subcategoría opcional por producto (lista `SUBCATEGORIES` del contrato, validada por categoría; filtro `?subcategory=`; entra a la búsqueda con su nombre). Migración `20261125120000_categorias_y_subcategoria`. Agrega valores a `Category`: se une a `main` y se despliega junto con el FRONT (nombres e íconos de las categorías nuevas), y el CATÁLOGO carga esas 52 filas después.
> API-11: transferencia (con **comprobante**: subida privada y revisión en el panel), contraentrega y **Wompi** listos (link firmado, eventos, verificación al volver, reintento y vencimiento con liberación de stock). **Wompi en producción desde el 2026-12-02**: compra de prueba aprobada en Sandbox (TC-EVRPJA, local), llaves de Producción puestas por el usuario en el panel de Railway (servicio api, `preserve()` en `railway.ts`), URL de eventos `/v1/payments/wompi/events` (verificado: rechaza firmas falsas con 401) y pantallas del FRONT (WEB-09) publicadas. Ojo en local: Wompi da 403 si `redirect-url` es `localhost`; usar `PUBLIC_WEB_URL=http://tienda.localhost:<puerto>`. Falta: la primera venta real con Wompi y, si se quiere, Mercado Pago.
> API-14 (2026-12-01, revisión de seguridad con la skill security-audit de Cloudflare): un desconocido podía dejar la tienda "agotada" con pedidos contraentrega o transferencia a nombre de un WhatsApp inventado, porque descontaban stock y nunca vencían (solo vencían los de Wompi); además, repitiendo líneas un pedido pasaba el tope de 20 unidades. Arreglo en `feat/back`: tope de **20 unidades por producto** por pedido (sumando líneas repetidas) y **vencimiento** de pedidos `pendiente`: transferencia sin comprobante a las **24 h** (`ORDER_HOLD_TRANSFER_HOURS`), contraentrega sin despachar a las **48 h** (`ORDER_HOLD_COD_HOURS`); cancela, devuelve el stock y libera la retoma. El proceso de cada 5 minutos ahora corre siempre, no solo con Wompi. Las instrucciones de transferencia avisan el plazo. Sin cambios de contrato. En producción desde el 2026-12-01 (API desde `main` 59eadf1, deploy a5713dbb; verificado con una cotización de 25 unidades que muestra el aviso del tope). Falta: que el FRONT muestre en el panel la hora límite de cada pedido pendiente.
> API-13: envío provisional configurable por env ($12.000, gratis desde $200.000); bloqueado hasta que el negocio defina zonas y montos.

## IA

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| IA-01 | Endpoint /chat con Claude Haiku (claude-haiku-5-5) + streaming | MVP | P1 | Por hacer | IA-WhatsApp | CHAT-01 |
| IA-02 | Contexto del bot: catálogo / compatibilidad / envíos / garantías / pagos | MVP | P1 | Por hacer | IA-WhatsApp | CHAT-02 |
| IA-03 | Prompt anti-alucinación + paso a humano por WhatsApp | MVP | P1 | Por hacer | IA-WhatsApp | CHAT-05 |
| IA-04 | Límites de uso y control de costos del bot | MVP | P1 | Por hacer | IA-WhatsApp | CHAT-03 |
| IA-05 | Bot recomienda productos como tarjetas con link | V1 | P2 | Por hacer | IA-WhatsApp | CHAT-08 |

## WHATSAPP

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| WA-01 | Links wa.me prellenados (pedido / producto / soporte) | MVP | P0 | Listo | IA-WhatsApp | WEB-07 |
| WA-02 | Plantillas de mensajes: confirmación / envío / postventa | V1 | P1 | Por hacer | IA-WhatsApp | ADMIN-28 |
| WA-03 | WhatsApp Business API: notificaciones de estado del pedido | V2 | P2 | Por hacer | IA-WhatsApp | STORE-26 |
| WA-04 | Mismo chatbot respondiendo dentro de WhatsApp | V2 | P2 | Por hacer | IA-WhatsApp | whatsapp_bot.py |

## REVOPS

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| OPS-01 | Analytics: GA4 + Meta Pixel con eventos de ecommerce | V1 | P1 | Por hacer | IA-WhatsApp | MKT-01/02 |
| OPS-02 | Carritos abandonados → recuperación por WhatsApp | V1 | P1 | Por hacer | IA-WhatsApp | STORE-11 / ADMIN-17 |
| OPS-03 | UTM en pedidos (de dónde vienen las ventas) | V1 | P1 | Por hacer | IA-WhatsApp | MKT-07 |
| OPS-04 | Dashboard ventas y margen por categoría | V1 | P2 | Por hacer | IA-WhatsApp | ADMIN-01/12 |
| OPS-05 | Segmentación de clientes (nuevo / recurrente / inactivo) | V2 | P2 | Por hacer | IA-WhatsApp | CRM-01 |

## NEGOCIO

| ID | Feature | Fase | Prio | Estado | Chat | Origen x(MAX) |
|---|---|---|---|---|---|---|
| BIZ-01 | Nombre / logo / dominio de la tienda | MVP | P0 | En progreso | Negocio | Nuevo |
| BIZ-02 | Catálogo inicial: fotos / precios / stock / compatibilidades | MVP | P0 | En progreso | Negocio | Nuevo |
| BIZ-03 | Políticas: garantía usados / devoluciones / envíos / privacidad | MVP | P0 | En progreso | Negocio | xmax-website legal |
| BIZ-04 | Número de WhatsApp Business de la tienda | MVP | P0 | Por hacer | Negocio | Nuevo |
| BIZ-05 | Cuenta en pasarela (Wompi o Mercado Pago) | V1 | P1 | En progreso | Negocio | PAY-05 |
| BIZ-06 | Google Business Profile (búsquedas "celulares cerca de mí") | V1 | P1 | Por hacer | Negocio | MKT-05 |
| BIZ-07 | Retoma: tabla de precios por modelo, descuentos por estado y política (IMEI, cédula, iCloud) | V1 | P1 | En progreso | Negocio | Nuevo |
| BIZ-08 | Dirección y horario de la tienda (recoger y valoración presencial) | V1 | P1 | En progreso | Negocio | Nuevo |
| BIZ-09 | Idea: servicio técnico / reparaciones (código ST-) | V2 | P2 | Por hacer | Negocio | Nuevo |
| BIZ-10 | Domicilios con Pacarito (conductores) | V1 | P1 | Bloqueado | Back | Nuevo |

> BIZ-01: nombre Tienda Celu (2026-11-21). Falta logo final, dominio y registro de marca en la SIC.
> BIZ-02 (chat CATÁLOGO): catálogo propuesto de 211 productos en `docs/catalogo/` (187 con foto oficial lista, skill `fotos-producto`). Decidido el 2026-11-25 (`docs/catalogo/DECISIONES.md`): stock inicial de 5; ganancia fija para celulares, tablets y lo de $500.000 o más, y % para lo demás (el usuario la revisa fila por fila); CPO como usado A con 100 % de batería, cada uno como producto aparte ("iPhone 13 CPO"); garantía de 12 meses para lo nuevo y 6 para lo usado y el CPO; los usados se cargan desde el panel; las filas dudosas ya se revisaron y quedan 6; los 45 productos de demostración de producción se desactivan antes de la carga real; forros y vidrios los sube el usuario luego. **Cargado en producción el 2026-11-25** con `docs/catalogo/scripts/desactivar_demo.py` y `cargar_catalogo.py`, que corrió el usuario: 45 productos de demostración desactivados y 148 productos creados (181 variantes, con sus fotos en Cloudinary), sin errores. Los 148 se compararon uno por uno contra el catálogo. Con el contrato 0.14.0 (en producción desde el 2026-12-01), el usuario corrió `cargar_catalogo.py --actualizar` el mismo día: 34 productos de las categorías nuevas (tablets, computadores, relojes, movilidad y otros) y la subcategoría de los 148 que ya estaban, más el conector USB-C del cargador de MacBook, sin errores. Los conteos por categoría y subcategoría cuadran con el catálogo. Ese mismo día se consiguieron las fotos de 4 productos más (Infinix XPAD 30E, Tecno MegaPad 10, Honor Pad X8d y el reloj itel Fit O23 Plus) y el usuario los cargó: **la tienda queda con 186 productos**. El 2026-12-01 el usuario también puso precio a las 2 filas que la lista traía sin precio (Galaxy A07 de 64 GB a $465.000 e iPhone 18 Pro Max de 256 GB a $6.199.000): falta que corra `--actualizar` en producción (187 productos). Falta: revisar la ganancia fila por fila, las 4 filas en "Revisar", los colores de las fotos y las fotos que faltan.
> BIZ-05: eligieron Wompi. Falta registrarse y pasar las llaves Sandbox (luego las de Producción).
> BIZ-07: regla definida (2026-11-22): precio NUEVO − 35 % menos puntos por estado. Falta que el negocio revise los puntos y ponga los precios nuevos reales en el panel.
> BIZ-08: `STORE_ADDRESS` y `STORE_HOURS` ya están en Railway. Falta confirmar que la dirección es la real y desplegar.
> BIZ-09: solo idea, NO construir por ahora (decisión del 2026-11-22).
> BIZ-10: esperando respuesta de Pacarito (mensaje del 2026-11-22). Si sí: botón "Pedir domicilio" en el panel que arma el mensaje por WhatsApp.
