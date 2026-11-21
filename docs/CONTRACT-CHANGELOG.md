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
