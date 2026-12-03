import { z } from "zod";
import {
  PhoneModel,
  PhoneModelListResponse,
  Product,
  SubcategoryListResponse,
  ProductListQuery,
  ProductListResponse,
} from "./catalog.ts";
import {
  CartQuote,
  CartQuoteRequest,
  CheckoutRequest,
  CheckoutResponse,
  OrderTracking,
  PaymentProofFields,
  TrackOrderDetailRequest,
  PaymentProofReceipt,
} from "./orders.ts";
import { ChatRequest, ChatStreamEvent } from "./chat.ts";

/**
 * Mapa de rutas públicas de la API v1. Front (cliente + mocks MSW) y back (rutas Fastify)
 * importan este objeto para no desalinearse. Cambiarlo = anotar en docs/CONTRACT-CHANGELOG.md.
 *
 * `stream: true` significa respuesta Server-Sent Events con eventos del esquema `response`.
 * Las rutas de administración (/v1/admin/*) se agregan cuando el back las defina (API-07/08).
 */
export const endpoints = {
  health: {
    method: "GET",
    path: "/health",
    response: z.object({ ok: z.literal(true) }),
  },
  listProducts: {
    method: "GET",
    path: "/v1/products",
    query: ProductListQuery,
    response: ProductListResponse,
  },
  getProduct: {
    method: "GET",
    path: "/v1/products/:slug",
    response: Product,
  },
  listPhoneModels: {
    method: "GET",
    path: "/v1/phone-models",
    response: PhoneModelListResponse,
  },
  getPhoneModel: {
    method: "GET",
    path: "/v1/phone-models/:slug",
    response: PhoneModel,
  },
  /** (0.17.0) Subcategorías activas para filtros y menú, por categoría y posición. Sin conteo de productos. */
  listSubcategories: {
    method: "GET",
    path: "/v1/subcategories",
    response: SubcategoryListResponse,
  },
  quoteCart: {
    method: "POST",
    path: "/v1/cart/quote",
    body: CartQuoteRequest,
    response: CartQuote,
  },
  checkout: {
    method: "POST",
    path: "/v1/checkout",
    body: CheckoutRequest,
    response: CheckoutResponse,
  },
  /** (0.15.0) Versión pública: solo estado y fechas (`detailHidden: true`). */
  trackOrder: {
    method: "GET",
    path: "/v1/orders/track/:code",
    response: OrderTracking,
  },
  /**
   * (0.15.0) Detalle del pedido (productos, total, ciudad y notas) con el WhatsApp del pedido.
   * 404 si el código no existe o el WhatsApp no coincide (mismo error: no revela pedidos ajenos).
   */
  trackOrderDetail: {
    method: "POST",
    path: "/v1/orders/track/:code",
    body: TrackOrderDetailRequest,
    response: OrderTracking,
  },
  /**
   * (0.6.0) El cliente sube el comprobante de su transferencia. multipart/form-data con `file`
   * + campos de PaymentProofFields. Errores: 404 si el código no existe o el WhatsApp no coincide
   * (mismo error: no revela pedidos ajenos), 409 si el pedido no es por transferencia o ya no está
   * pendiente / en revisión, 400 si el archivo no es de un tipo aceptado o pesa más de 5 MB.
   */
  uploadPaymentProof: {
    method: "POST",
    path: "/v1/orders/:code/payment-proof",
    contentType: "multipart/form-data",
    fields: PaymentProofFields,
    response: PaymentProofReceipt,
  },
  chat: {
    method: "POST",
    path: "/v1/chat",
    body: ChatRequest,
    response: ChatStreamEvent,
    stream: true,
  },
} as const;

export type EndpointName = keyof typeof endpoints;

/** Rellena los parámetros de una ruta: buildPath("/v1/products/:slug", { slug: "x" }). */
export function buildPath(path: string, params: Record<string, string> = {}): string {
  return path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
    const value = params[key];
    if (value === undefined) throw new Error(`Falta el parámetro "${key}" para ${path}`);
    return encodeURIComponent(value);
  });
}
