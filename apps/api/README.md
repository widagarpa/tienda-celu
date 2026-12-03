# apps/api — API (Back)

Dueño: **Chat BACK** (rama `feat/back`). Los módulos `src/modules/{chat,whatsapp,analytics}`
y la ruta `/v1/chat` son del **Chat IA & WhatsApp & RevOps** (rama `feat/ia-whatsapp`).

Fastify 5 + Prisma 7 (driver `pg`) + PostgreSQL 17 + zod 4. Valida **entrada y salida** con los esquemas de
`@tienda-celu/contracts` y respeta las rutas de `packages/contracts/src/endpoints.ts` (públicas) y
`packages/contracts/src/admin.ts` (panel). Corre TypeScript directo con Node 24 (sin compilar).

## Arrancar

```bash
# desde la raíz del monorepo
cp .env.example .env          # opcional: sin .env se usan los valores de desarrollo
npm install
npm run db:up                 # Postgres en localhost:5433 (Docker Desktop abierto)
npm run db:migrate            # aplica prisma/migrations
npm run db:seed               # catálogo inicial (45 productos, 16 modelos) + primer admin
npm run dev:api               # http://localhost:4000  ·  OpenAPI en http://localhost:4000/docs
```

La API escucha en `::` (IPv4 + IPv6, igual que en Railway). Así `http://localhost:4000` conecta al
instante; con `0.0.0.0` (solo IPv4) cada conexión tardaba ~200 ms en Windows, porque `localhost`
prueba primero `::1`. Si tu equipo no tiene IPv6, pon `API_HOST=0.0.0.0`.

Panel admin en desarrollo: `admin@tiendacelu.local` / `tiendacelu-dev-2026` (o lo que pongas en
`ADMIN_EMAIL` / `ADMIN_PASSWORD` **antes** del primer seed). En producción son obligatorios.

## Probar el front contra la API real

En `.env` de la raíz: `NEXT_PUBLIC_USE_MOCKS=false` y `NEXT_PUBLIC_API_URL=http://localhost:4000`,
luego `npm run dev:api` y `npm run dev:web`. Los ids del seed son los mismos de los fixtures, así
que un carrito armado con los mocks sigue funcionando.

## Scripts (`npm run <script> -w apps/api`)

| Script | Qué hace |
|---|---|
| `dev` | API con recarga (`node --watch`) |
| `start` | API sin recarga |
| `test` | Tests de integración contra Postgres en el schema `test` (no toca tus datos) |
| `typecheck` | `tsc` sin emitir |
| `db:migrate` | `prisma migrate deploy` |
| `db:migrate:dev` | Crear una migración nueva tras cambiar `prisma/schema.prisma` |
| `db:seed` | Seed idempotente (no pisa el stock de lo que ya existe) |
| `db:studio` | Prisma Studio |

Todos cargan `../../.env` con `scripts/with-env.ts`.

## Rutas

Públicas (contrato `endpoints`): `GET /health`, `GET /v1/products`, `GET /v1/products/:slug`,
`GET /v1/phone-models`, `GET /v1/phone-models/:slug`, `POST /v1/cart/quote`, `POST /v1/checkout`,
`GET /v1/orders/track/:code`. Extra: `GET /health/db`.

Catálogo (`GET /v1/products`, contratos 0.9.0 y 0.10.0):
- El resumen trae las variantes livianas, así la home y las tarjetas se arman en 1 llamada.
- Los agotados van al final en cualquier orden.
- **Compatibilidad**: la regla está en el contrato (`fitsPhoneModel`). Un cargador, audio o accesorio
  sin modelos listados le sirve a todos, salvo que tenga conector (Lightning / USB-C / micro USB): en
  ese caso solo a los modelos con ese conector.
- **Búsqueda**: ignora tildes, entiende sinónimos y reconoce el modelo ("cargador a05s" trae lo que le
  sirve al A05s; "iphone 13 pro" no es el iPhone 13).
- Si no encuentra nada, trae `suggestions` y anota la búsqueda (sin datos personales) para el panel.

Admin (contrato `adminEndpoints`, `Authorization: Bearer <token>`): login/logout/me, CRUD de
productos y variantes, compatibilidad y conector, modelos de celular, ajuste de stock con bitácora,
inventario con alerta de stock bajo, pedidos (listar, detalle, cambiar estado), "lo que buscan y no
tenemos" (`GET /v1/admin/search-misses`). Roles: `admin`
(todo) y `staff` (ve todo, ajusta stock y cambia estados; no edita productos ni precios).
El admin gestiona el equipo en `/v1/admin/users` (crear, rol, desactivar, desbloquear, restablecer
clave; siempre queda al menos un admin activo) y cada usuario cambia su clave en
`POST /v1/admin/auth/password` (una clave actual equivocada cuenta como intento fallido: 5 en 15 min
bloquean la cuenta y cierran sus sesiones). Las rutas admin verifican la sesión en `preValidation`:
después del rate limit (los 401/403 también cuentan) y antes de validar el cuerpo.

Retoma y tienda (contrato `tradeInEndpoints`, 0.3.0): `GET /v1/store`, `GET /v1/trade-in/models`,
`POST /v1/trade-in/quote`, `POST /v1/trade-in/requests`, `GET /v1/trade-in/requests/:code`,
`POST /v1/trade-in/requests/:code/decision` y el panel `/v1/admin/trade-in/*`.

## Retoma (recibir el celular del cliente como parte de pago)

1. **Calculadora** (`src/modules/tradein/calc.ts`): valor base del modelo y capacidad (tabla
   `TradeInPrice`) menos porcentajes por estado: pantalla, carcasa, batería bajo 80 % o sin dato,
   Face ID / huella, cámaras, sin caja. Redondea hacia abajo a $10.000 y da un rango (−10 %). Si no
   enciende o tiene la cuenta de iCloud / Google sin cerrar, solo se valora en la tienda.
2. **Formulario**: valoración `en_linea` (fotos por WhatsApp) o `en_tienda` (día y franja preferidos);
   el equipo se entrega en la tienda o se recoge a domicilio. Código `RT-XXXXXX`.
3. **Oferta final**: el staff la pone desde el panel; el cliente la acepta o rechaza en la web
   confirmando con su WhatsApp (o la tienda la marca aceptada si dijo que sí por WhatsApp).
4. **Descuento**: con la oferta aceptada, `tradeInCode` en la cotización y el checkout descuenta el
   valor (una sola vez, mismo WhatsApp). Cancelar el pedido libera la retoma.

Los valores y porcentajes del seed son ILUSTRATIVOS: el negocio los ajusta en el panel
(`PUT /v1/admin/trade-in/prices/:phoneModelId` y `PUT /v1/admin/trade-in/settings`).

**Recoger en tienda** se activa al configurar `STORE_ADDRESS` (y ciudad y horario) en el `.env`.

## Fotos de producto con Cloudinary (API-08)

El panel sube la foto a `POST /v1/admin/uploads/product-image` (solo admin, JPG/PNG/WEBP de máximo 10 MB).
La API la sube firmada a Cloudinary (el secreto nunca llega al navegador) y responde con el link, que se
guarda en `images` del producto o de la variante.

Cloudinary la guarda ya achicada: máximo 1600 px por lado, con una transformación "incoming" firmada
(contrato 0.12.0). Para mostrarla, la web pide cada tamaño con `cloudinaryImageUrl` / `cloudinaryLoader`
del contrato, en AVIF/WebP desde el CDN. Una tarjeta pesa ~21 KB frente a los ~29 KB del optimizador de
Next, y carga más de 2 veces más rápido (ver CONTRACT-CHANGELOG 0.12.0).

Para activarlo:

1. Crear una cuenta gratuita en Cloudinary.
2. En Cloudinary → **Settings → API Keys**, copiar la "API environment variable"
   (`cloudinary://API_KEY:API_SECRET@CLOUD_NAME`).
3. Pegarla como `CLOUDINARY_URL=` en el `.env` de la raíz (desarrollo) y como variable de la API en Railway
   (producción). Es un secreto: no va al repo ni al chat.
4. Opcional: `CLOUDINARY_FOLDER` (por defecto `tienda-celu/productos`).

En Railway, una variable nueva queda **preparada** (en morado, "Apply N changes") hasta que se da **Deploy**.
Y el código de las fotos solo llega a producción cuando se vuelve a desplegar la API con este `main`.

`GET /v1/admin/uploads/status` dice si está activo, y con `?check=true` prueba las llaves contra Cloudinary sin
subir nada. Si `CLOUDINARY_URL` está mal escrita, **la API no se cae**: las fotos quedan apagadas, se avisa en
el log al arrancar, y el estado (`reason`) dice qué corregir sin mostrar el secreto. Se aceptan los errores
típicos al pegarla (con `CLOUDINARY_URL=` adelante o entre comillas). Sin `CLOUDINARY_URL`, subir responde 409
y el panel sigue aceptando links. Los tests usan un Cloudinary falso: nunca suben a la cuenta real.

## Comprobante de transferencia (WEB-14)

`POST /v1/orders/:code/payment-proof` (multipart: `file`, `whatsapp`, `note`): JPG, PNG, WEBP o PDF de máximo
5 MB, validado por su contenido real. El pedido pasa a "pago en revisión". El archivo se guarda en una carpeta
PRIVADA (`UPLOADS_DIR`, por defecto `apps/api/storage`, fuera del repo) y solo se descarga desde el panel con
sesión (`GET /v1/admin/orders/:code/payment-proof`). En producción conviene un almacenamiento privado
persistente (S3 / Cloudinary privado): el disco de servicios como Railway se borra en cada despliegue.

## Regla de retoma del negocio (BIZ-07)

Parte del precio del teléfono **nuevo** − 35 % (equipo perfecto = 65 %); cada respuesta resta puntos;
≤ 30 % no se compra, > 55 % se compra, en medio se revisa en la tienda. La función es `priceTradeIn()` de
`@tienda-celu/contracts` (la misma que usa el front). El precio nuevo sale de la tabla de retoma o, si falta,
del celular nuevo de ese modelo y capacidad en el catálogo. El IMEI se valida (Luhn) y la tienda registra la
revisión en imeicolombia.com.co: "reportado" rechaza la solicitud y no se puede completar sin "sin reporte".

## Pagos en línea con Wompi (API-11)

1. **Llaves**: en el dashboard de comercios de Wompi → Desarrolladores, copia al `.env` la llave pública,
   la privada, el secreto de **integridad** y el de **eventos** (empieza con las de Sandbox).
2. **URL de eventos** (en el dashboard, una por ambiente): `https://<tu-api>/v1/payments/wompi/events`.
   En local Wompi no llega a `localhost`; usa un túnel (p. ej. `cloudflared tunnel --url http://localhost:4000`)
   o confía en la verificación: al volver del pago el front llama a `/v1/payments/wompi/verify`.
3. **Flujo**: checkout "wompi" → reserva stock → link firmado (`TC-XXXXXX-1`, plazo 60 min) → el cliente paga
   → evento `transaction.updated` → pedido "pagado". Rechazado → sigue pendiente y puede reintentar
   (`TC-XXXXXX-2`, …). Vencido → se cancela solo y libera stock (tarea cada 5 min en `npm run dev:api`).
4. **Seguridad**: los secretos nunca salen del servidor; los eventos se aceptan solo con firma válida y del
   ambiente correcto; un pago aprobado con monto distinto no marca el pedido como pagado.

## Decisiones

- **Errores**: siempre `{ error: { code, message, details? } }`, mensajes en español (zod con
  locale `es`). Sin stock → `409 OUT_OF_STOCK` con `details: { variantId, available }`.
- **Stock atómico**: el checkout descuenta con `UPDATE … WHERE stock >= cantidad` dentro de una
  transacción; dos compras de la última unidad → una gana, la otra recibe 409. Cada cambio de stock
  queda en `InventoryMovement` (venta, cancelación, ajuste, ingreso). Cancelar un pedido devuelve el stock.
- **Búsqueda**: `Product.searchText` normalizado (sin tildes) con nombre, marca, categoría,
  variantes, condición y nombres/aliases de los modelos compatibles. Sinónimos de
  `src/modules/catalog/search.ts` (los mismos del mock del front). Se recalcula al editar
  productos, variantes o modelos.
- **Compatibilidad**: `phoneModelId` (id o slug) = el celular + accesorios que lo listan +
  universales (cargadores, audio y accesorios sin modelos listados; gaming no es universal).
- **Envío provisional**: `SHIPPING_FLAT_COP` / `FREE_SHIPPING_FROM_COP` (12.000 / 200.000).
- **Pagos**: transferencia y contraentrega. Wompi / Mercado Pago → 400 hasta API-11.
- **Login**: scrypt, token opaco (se guarda solo su SHA-256), 5 intentos fallidos en 15 min
  bloquean la cuenta 15 min, mismo mensaje exista o no el correo.
- **Seguridad**: helmet, CORS solo para `API_CORS_ORIGIN`, rate limit global (300/min/IP),
  checkout (10/min) y login (10/min). Localhost está en la lista blanca en desarrollo porque el
  servidor de Next hace muchas consultas; en producción configura `RATE_LIMIT_ALLOWLIST` /
  `API_TRUST_PROXY` con la IP del servidor del front.
- **Orden del catálogo en memoria**: "precio desde" es un agregado de variantes; con cientos de
  productos se filtra en SQL y se ordena/pagina en memoria. Si pasa de miles, desnormalizar `minPriceCop`.
