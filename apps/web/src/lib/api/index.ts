import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  ApiError,
  CartQuote,
  CheckoutResponse,
  OrderTracking,
  PaymentProofReceipt,
  PhoneModel,
  PhoneModelListResponse,
  Product,
  ProductListResponse,
  buildPath,
  endpoints,
  paymentEndpoints,
  StoreInfo,
  SubcategoryListResponse,
  type SubcategoryItem,
  TradeInCreateResponse,
  TradeInModelListResponse,
  TradeInQuote,
  TradeInRequestView,
  tradeInEndpoints,
  type CartQuoteRequest,
  type Category,
  type CheckoutRequest,
  type ProductListQuery,
  type ProductSummary,
  type TradeInCreateRequest,
  type TradeInDecisionRequest,
  type TradeInQuoteRequest,
} from "@tienda-celu/contracts";
import { SUBCATEGORIES } from "@tienda-celu/contracts/subcategories";
import type { z } from "zod";
import * as mock from "./mock";
import * as mockTradeIn from "./mock-tradein";
import type { CheckoutResult, Result } from "./types";
import { API_TIMEOUT_MS, API_URL } from "@/lib/api-url";
import { forwardedClientIp } from "@/lib/client-ip";
import { toCatalogItem, type CatalogItem } from "@/lib/product-helpers";

/**
 * Capa de datos del front. Todas las páginas leen de aquí, nunca de los fixtures directo.
 *
 *   NEXT_PUBLIC_USE_MOCKS=true  (por defecto) → datos en memoria (./mock.ts)
 *   NEXT_PUBLIC_USE_MOCKS=false               → API real (ver lib/api-url.ts)
 *
 * Las respuestas de la API se validan con los esquemas del contrato: si el back cambia
 * algo sin avisar, falla aquí con un error claro y no en medio de la UI.
 */
const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";

async function request<T extends z.ZodType>(
  schema: T,
  path: string,
  init?: RequestInit & { query?: Record<string, unknown> },
): Promise<z.output<T>> {
  const url = new URL(path, API_URL);
  for (const [k, v] of Object.entries(init?.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
    signal: init?.signal ?? AbortSignal.timeout(API_TIMEOUT_MS.read),
  });
  if (!res.ok) throw new Error(`API ${init?.method ?? "GET"} ${path} → ${res.status}`);
  return schema.parse(await res.json());
}

async function requestOrNull<T extends z.ZodType>(schema: T, path: string, init?: RequestInit): Promise<z.output<T> | null> {
  try {
    return await request(schema, path, init);
  } catch (e) {
    if (e instanceof Error && e.message.endsWith("→ 404")) return null;
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Catálogo (cacheado unos minutos; se invalida con la etiqueta "catalogo")
// ---------------------------------------------------------------------------

export async function listPhoneModels() {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  if (USE_MOCKS) return mock.listPhoneModels();
  return request(PhoneModelListResponse, endpoints.listPhoneModels.path);
}

/**
 * (0.17.0) Subcategorías activas que maneja el panel, en su orden. Si la API no responde o aún no
 * las tiene, las del contrato: el buscador nunca se queda sin filtro "Tipo" por esto.
 */
export async function listSubcategories(): Promise<SubcategoryItem[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  if (!USE_MOCKS) {
    try {
      return (await request(SubcategoryListResponse, endpoints.listSubcategories.path)).items;
    } catch {
      // cae a la lista del contrato
    }
  }
  return Object.entries(SUBCATEGORIES).flatMap(([category, list]) =>
    list.map((s, position) => ({ id: s.key, category: category as Category, key: s.key, label: s.label, position })),
  );
}

export async function listProducts(query: ProductListQuery = {}) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  if (USE_MOCKS) return mock.listProducts(query);
  return request(ProductListResponse, endpoints.listProducts.path, { query });
}

export async function getProduct(slug: string): Promise<Product | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  if (USE_MOCKS) return mock.getProduct(slug);
  return requestOrNull(Product, buildPath(endpoints.getProduct.path, { slug }));
}

export async function getPhoneModel(slug: string): Promise<PhoneModel | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  if (USE_MOCKS) return mock.getPhoneModel(slug);
  return requestOrNull(PhoneModel, buildPath(endpoints.getPhoneModel.path, { slug }));
}

/**
 * "Lo más pedido" de la home: los primeros `limit` productos (disponibles, destacados y recientes)
 * con variantes y compatibilidades. Con la API 0.9.0+ es una sola llamada. Es solo una muestra: lo
 * que no puede quedarse corto (retoma, buscador, Mi celu, relacionados) usa `listAllProducts` o pide
 * a la API con filtros.
 */
export async function listCatalogForHome(limit = 24, category?: Category): Promise<CatalogItem[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  if (USE_MOCKS) {
    return (await mock.listFullProducts()).filter((p) => !category || p.category === category).slice(0, limit).map(toCatalogItem);
  }
  const list = await listProducts({ pageSize: limit, category });
  return toCatalogItems(list.items);
}

/** Máximo de productos por página que acepta la API (`Pagination` del contrato). */
const MAX_PAGE_SIZE = 60;
/** Tope por si algo raro pasa: 20 páginas son 1.200 productos. */
const MAX_PAGES = 20;

/**
 * Todos los productos de un listado, recorriendo las páginas de la API (máximo 60 por página).
 * Para lo que no puede quedarse corto con el catálogo real: los celulares de la retoma, las marcas y
 * sugerencias del buscador, las categorías de la home y el sitemap.
 */
export async function listAllProducts(query: Omit<ProductListQuery, "page" | "pageSize"> = {}): Promise<CatalogItem[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");
  const first = await listProducts({ ...query, page: 1, pageSize: MAX_PAGE_SIZE });
  const pages = Math.min(MAX_PAGES, Math.ceil(first.total / MAX_PAGE_SIZE));
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => listProducts({ ...query, page: i + 2, pageSize: MAX_PAGE_SIZE })),
  );
  // Si el catálogo cambia entre una página y otra, un producto podría llegar dos veces: queda una.
  const byId = new Map<string, ProductSummary>();
  for (const page of [first, ...rest]) for (const p of page.items) if (!byId.has(p.id)) byId.set(p.id, p);
  return toCatalogItems([...byId.values()]);
}

const hasVariants = (s: ProductSummary): s is ProductSummary & { variants: NonNullable<ProductSummary["variants"]> } =>
  !!s.variants;

/**
 * Resúmenes → productos del catálogo. La API 0.9.0+ ya manda las variantes en el resumen; con una
 * API anterior se pide el detalle de cada producto (cacheado), como antes.
 */
export async function toCatalogItems(items: ProductSummary[]): Promise<CatalogItem[]> {
  if (items.every(hasVariants)) return items.map((s) => ({ ...s, compatibleModelIds: s.compatibleModelIds ?? [] }));
  const full = await Promise.all(items.map((s) => getProduct(s.slug)));
  return full.filter((p): p is Product => p !== null).map(toCatalogItem);
}

// ---------------------------------------------------------------------------
// Carrito (sin caché: precios y stock al momento)
// ---------------------------------------------------------------------------

export async function quoteCart(req: CartQuoteRequest): Promise<CartQuote> {
  if (USE_MOCKS) return mock.quoteCart(req);
  return request(CartQuote, endpoints.quoteCart.path, { method: "POST", body: JSON.stringify(req), headers: await forwardedClientIp() });
}

// ---------------------------------------------------------------------------
// Pedidos (sin caché)
// ---------------------------------------------------------------------------

export async function checkout(req: CheckoutRequest): Promise<CheckoutResult> {
  if (USE_MOCKS) return mock.checkout(req);
  const res = await fetch(new URL(endpoints.checkout.path, API_URL), {
    method: "POST",
    headers: { "content-type": "application/json", ...(await forwardedClientIp()) },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(API_TIMEOUT_MS.write),
  });
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: CheckoutResponse.parse(body) };
  const parsed = ApiError.safeParse(body);
  return {
    ok: false,
    error: parsed.success
      ? parsed.data.error
      : { code: "INTERNAL_ERROR", message: "No pudimos crear el pedido. Inténtalo de nuevo." },
  };
}

/**
 * (WEB-14) Sube el comprobante de transferencia. `form` lleva file + whatsapp (+ note), igual que
 * espera la API (multipart). El archivo nunca queda en una URL pública.
 */
export async function uploadPaymentProof(code: string, form: FormData): Promise<Result<PaymentProofReceipt>> {
  if (USE_MOCKS) {
    const file = form.get("file") as File;
    return mock.uploadPaymentProof(code, String(form.get("whatsapp")), { type: file.type, size: file.size });
  }
  const res = await fetch(new URL(buildPath(endpoints.uploadPaymentProof.path, { code }), API_URL), {
    method: "POST",
    body: form,
    headers: await forwardedClientIp(),
    signal: AbortSignal.timeout(API_TIMEOUT_MS.upload),
  });
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: PaymentProofReceipt.parse(json) };
  const parsed = ApiError.safeParse(json);
  if (res.status === 404 && (!parsed.success || /no existe la ruta/i.test(parsed.data.error.message))) {
    // La API todavía no tiene la ruta (WEB-14 depende del back).
    return { ok: false, error: { code: "NOT_FOUND", message: "Todavía no podemos recibir archivos aquí. Envíanos el comprobante por WhatsApp." } };
  }
  return {
    ok: false,
    error: parsed.success ? parsed.data.error : { code: "INTERNAL_ERROR", message: "No pudimos subir el comprobante. Inténtalo de nuevo." },
  };
}

export async function trackOrder(code: string): Promise<OrderTracking | null> {
  if (USE_MOCKS) return mock.trackOrder(code);
  return requestOrNull(OrderTracking, buildPath(endpoints.trackOrder.path, { code }), { headers: await forwardedClientIp() });
}

/** (0.15.0) Detalle del pedido (productos, total, ciudad y notas) con el WhatsApp del pedido. */
export async function trackOrderDetail(code: string, whatsapp: string): Promise<Result<OrderTracking>> {
  if (USE_MOCKS) return mock.trackOrderDetail(code, whatsapp);
  const r = await post(OrderTracking, buildPath(endpoints.trackOrderDetail.path, { code }), { whatsapp });
  // La API responde igual a un código que no existe y a un WhatsApp que no coincide.
  if (!r.ok && r.error.code === "NOT_FOUND") {
    return { ok: false, error: { ...r.error, message: "Ese WhatsApp no coincide con el del pedido." } };
  }
  return r;
}

/**
 * API-11: al volver de Wompi (`/pedido/<código>?id=<transacción>`) se pide a la API que consulte la
 * transacción y actualice el pedido. Si falla, null: la página muestra el rastreo normal.
 */
export async function verifyWompiPayment(transactionId: string): Promise<OrderTracking | null> {
  if (USE_MOCKS) return null;
  try {
    const r = await post(OrderTracking, paymentEndpoints.wompiVerify.path, { transactionId });
    return r.ok ? r.data : null;
  } catch {
    return null;
  }
}

/** API-11: nuevo link de pago de Wompi para un pedido pendiente (pago rechazado, vencido o ventana cerrada). */
export async function retryWompiPayment(code: string, whatsapp: string): Promise<Result<z.output<typeof paymentEndpoints.retryPayment.response>>> {
  if (USE_MOCKS) return { ok: false, error: { code: "INTERNAL_ERROR", message: "El pago en línea no está disponible en modo de prueba." } };
  return post(paymentEndpoints.retryPayment.response, buildPath(paymentEndpoints.retryPayment.path, { code }), { whatsapp });
}

// ---------------------------------------------------------------------------
// Tienda y retoma (0.3.0)
// ---------------------------------------------------------------------------

/** POST que devuelve los errores esperados de la API (ApiError) como resultado, no como excepción. */
async function post<T extends z.ZodType>(schema: T, path: string, body: unknown): Promise<Result<z.output<T>>> {
  const res = await fetch(new URL(path, API_URL), {
    method: "POST",
    headers: { "content-type": "application/json", ...(await forwardedClientIp()) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(API_TIMEOUT_MS.write),
  });
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: schema.parse(json) };
  const parsed = ApiError.safeParse(json);
  return {
    ok: false,
    error: parsed.success ? parsed.data.error : { code: "INTERNAL_ERROR", message: "Algo falló. Inténtalo de nuevo." },
  };
}

/** Dirección, horario y si se puede recoger en tienda / hacer retoma. */
export async function getStoreInfo(): Promise<StoreInfo> {
  "use cache";
  cacheLife("minutes");
  cacheTag("tienda");
  if (USE_MOCKS) return mockTradeIn.mockStore;
  return request(StoreInfo, tradeInEndpoints.store.path);
}

export async function listTradeInModels(): Promise<z.output<typeof TradeInModelListResponse>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("retoma");
  if (USE_MOCKS) return mockTradeIn.mockTradeInModels();
  return request(TradeInModelListResponse, tradeInEndpoints.listModels.path);
}

export async function quoteTradeIn(req: TradeInQuoteRequest): Promise<Result<TradeInQuote>> {
  if (USE_MOCKS) return mockTradeIn.mockTradeInQuote(req);
  return post(TradeInQuote, tradeInEndpoints.quote.path, req);
}

export async function createTradeIn(req: TradeInCreateRequest): Promise<Result<TradeInCreateResponse>> {
  if (USE_MOCKS) return mockTradeIn.mockCreateTradeIn(req);
  return post(TradeInCreateResponse, tradeInEndpoints.createRequest.path, req);
}

/** Sin caché: el estado cambia cuando la tienda revisa el equipo. */
export async function getTradeIn(code: string): Promise<TradeInRequestView | null> {
  if (USE_MOCKS) return mockTradeIn.mockGetTradeIn(code);
  return requestOrNull(TradeInRequestView, buildPath(tradeInEndpoints.getRequest.path, { code }), {
    headers: await forwardedClientIp(),
  });
}

export async function decideTradeIn(code: string, req: TradeInDecisionRequest): Promise<Result<TradeInRequestView>> {
  if (USE_MOCKS) return mockTradeIn.mockDecideTradeIn(code, req);
  return post(TradeInRequestView, buildPath(tradeInEndpoints.decide.path, { code }), req);
}
