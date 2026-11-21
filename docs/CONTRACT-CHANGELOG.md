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

## Propuestas abiertas (sin aplicar)

- **Front → Back (2026-11-21):** la home y la búsqueda filtran por "¿Cuál es tu celular?". Hoy el front
  pide el detalle de cada producto para saber su compatibilidad. Propuesta retrocompatible: agregar a
  `ProductSummary` los campos opcionales `phoneModelId` y `compatibleModelIds`. El front ya los usaría
  sin cambios grandes (`apps/web/src/lib/api/index.ts` → `listCatalogForHome`).
- **Búsqueda (q):** el mock del front aplica sinónimos de cómo busca la gente (funda/estuche/carcasa→forro, mica/protector→vidrio, mando→control, play→ps, usado/segunda→reacondicionado), ignora tildes y busca también en los nombres de los modelos compatibles. El back debería replicarlo en `GET /v1/products?q=` (lista en `apps/web/src/lib/api/mock.ts`, `SYNONYMS`).
- **Envío:** el mock del front usa una regla provisional ($12.000, gratis desde $200.000). La regla
  real por zonas la define el back (API-13) y la devuelve `CartQuote.shippingCop`.
