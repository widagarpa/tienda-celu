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

- ✅ **Compatibilidad en `ProductSummary`** (Front → Back): aplicada en 0.2.0.
- ✅ **Sinónimos de búsqueda** (funda/estuche/carcasa→forro, mica/protector→vidrio, mando→control,
  play→ps, usado/segunda→reacondicionado, sin tildes, por nombres de modelos compatibles): aplicados en
  la API (`apps/api/src/modules/catalog/search.ts`), los mismos del mock del front.
- ⏳ **Envío por zonas** (API-13): hoy regla provisional configurable (`SHIPPING_FLAT_COP` /
  `FREE_SHIPPING_FROM_COP` = 12.000 / 200.000) hasta que el negocio confirme montos. La API devuelve
  el valor en `CartQuote.shippingCop`.
