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
- **Fixtures**: 4 modelos de celular y 6 productos de ejemplo (`@tienda-cel/contracts/fixtures`).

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
- Búsqueda: el mock separa "ps5" → "ps 5" con `/([a-z])(\d)/`, que convierte "a15" en "a1 a 15" y
  hace que buscar "a15" no encuentre nada. La API usa `\d+`. Conviene el mismo arreglo en el mock.
- `phoneModelId` acepta también el slug del modelo (`?phoneModelId=iphone-13`).
