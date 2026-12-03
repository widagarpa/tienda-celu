import { z } from "zod";
import { ColombianMobile, Cop, Id, IsoDate } from "./primitives.ts";

// ---------------------------------------------------------------------------
// Carrito (vive en el navegador; el servidor solo recibe los ítems al pagar)
// ---------------------------------------------------------------------------

export const CartItem = z.object({
  variantId: Id,
  quantity: z.number().int().min(1).max(20),
});

export const Cart = z.object({
  items: z.array(CartItem).max(50),
});

/** POST /v1/cart/quote — precios y stock actuales del carrito antes del checkout. */
/**
 * (0.3.0) Cómo recibe el cliente el pedido.
 * - domicilio: envío a la dirección de `shipping` (por defecto).
 * - recoger_en_tienda: sin costo de envío; la API guarda como `shipping` la dirección de la tienda
 *   (GET /v1/store) e ignora la que llegue. El front puede mandar la de la tienda.
 */
export const FulfillmentMethod = z.enum(["domicilio", "recoger_en_tienda"]);

/**
 * (0.18.0) Zona de domicilio. Solo envíos locales (no hay envío nacional); la API fija el precio:
 * pereira = Pereira perímetro urbano y Cuba; dosquebradas = Dosquebradas y Parque Industrial;
 * cercanias = Galicia, Cerritos y Santa Rosa. La lista con nombres y precios viene en StoreInfo.shippingZones.
 */
export const ShippingZoneId = z.enum(["pereira", "dosquebradas", "cercanias"]);
export const ShippingZone = z.object({ id: ShippingZoneId, name: z.string(), priceCop: Cop });

export const CartQuoteRequest = Cart.extend({
  /** (0.3.0) Recoger en tienda → envío $0. */
  fulfillmentMethod: FulfillmentMethod.optional(),
  /** (0.3.0) Código RT-XXXXXX de una retoma con oferta aceptada: se descuenta del total. */
  tradeInCode: z.string().trim().max(12).optional(),
  city: z.string().optional(),
  couponCode: z.string().trim().max(40).optional(),
  /** (0.18.0) Zona de domicilio; sin ella se cotiza con la zona más barata. */
  zone: ShippingZoneId.optional(),
});

export const QuotedLine = z.object({
  variantId: Id,
  productName: z.string(),
  variantLabel: z.string(),
  imageUrl: z.url(),
  unitPriceCop: Cop,
  quantity: z.number().int().min(1),
  available: z.number().int().nonnegative(),
  lineTotalCop: Cop,
});

export const CartQuote = z.object({
  lines: z.array(QuotedLine),
  subtotalCop: Cop,
  shippingCop: Cop,
  discountCop: Cop,
  totalCop: Cop,
  /** Avisos legibles: "Solo quedan 2 unidades", "Cupón vencido". */
  warnings: z.array(z.string()).default([]),
  /**
   * (0.16.0, opcional) Cupón aplicado. `discountCop` del cupón ya va sumado en el `discountCop` total
   * (que también incluye la retoma). Ausente si no se mandó cupón o no aplica.
   */
  coupon: z.object({ code: z.string(), discountCop: Cop }).optional(),
  /** (0.16.0, opcional) Por qué no aplica el cupón ("El cupón X venció el …"). También va en `warnings`. */
  couponError: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Checkout y pedidos
// ---------------------------------------------------------------------------

export const PaymentMethod = z.enum([
  "wompi", // tarjeta, PSE, Nequi vía pasarela
  "mercadopago",
  "transferencia", // Nequi / Bre-B / Bancolombia con comprobante
  "contraentrega",
]);

/** (0.5.0) Estados de una transacción de pago en línea (Wompi). */
export const PaymentStatus = z.enum(["PENDING", "APPROVED", "DECLINED", "VOIDED", "ERROR"]);

/** (0.5.0) Último intento de pago en línea de un pedido (sin datos de la tarjeta). */
export const PaymentSummary = z.object({
  provider: z.literal("wompi"),
  status: PaymentStatus,
  /** "CARD", "PSE", "NEQUI", "BANCOLOMBIA_TRANSFER"… cuando Wompi lo informa. */
  methodType: z.string().optional(),
  /** Hasta cuándo se puede pagar antes de que el pedido se cancele solo. */
  expiresAt: IsoDate,
});

export const OrderStatus = z.enum([
  "pendiente", // creado, esperando pago
  "pago_en_revision", // subió comprobante de transferencia
  "pagado",
  "enviado",
  "entregado",
  "cancelado",
]);

export const Customer = z.object({
  name: z.string().trim().min(2).max(80),
  /** WhatsApp es obligatorio: es el canal principal de la tienda. */
  whatsapp: ColombianMobile,
  email: z.email().optional(),
});

export const ShippingAddress = z.object({
  department: z.string().trim().min(2),
  city: z.string().trim().min(2),
  address: z.string().trim().min(5).max(160),
  neighborhood: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(200).optional(),
  /** (0.18.0) Zona de domicilio. Si falta, la API la deduce de `city`; fuera de las zonas responde 400. */
  zone: ShippingZoneId.optional(),
});

export const Utm = z.object({
  source: z.string().max(100).optional(),
  medium: z.string().max(100).optional(),
  campaign: z.string().max(100).optional(),
  content: z.string().max(100).optional(),
  term: z.string().max(100).optional(),
});

export const CheckoutRequest = z.object({
  customer: Customer,
  shipping: ShippingAddress,
  items: z.array(CartItem).min(1).max(50),
  paymentMethod: PaymentMethod,
  couponCode: z.string().trim().max(40).optional(),
  utm: Utm.optional(),
  /** Acepta términos y política de datos (Ley 1581 de 2012). */
  acceptsTerms: z.literal(true),
  /** (0.3.0) Por defecto "domicilio". */
  fulfillmentMethod: FulfillmentMethod.optional(),
  /** (0.3.0) Retoma con oferta aceptada (RT-XXXXXX) que se descuenta del pedido. */
  tradeInCode: z.string().trim().max(12).optional(),
});

export const OrderItem = z.object({
  variantId: Id,
  productName: z.string(),
  variantLabel: z.string(),
  unitPriceCop: Cop,
  quantity: z.number().int().min(1),
});

export const StatusChange = z.object({
  status: OrderStatus,
  at: z.iso.datetime({ offset: true }),
  note: z.string().optional(),
});

/** Código público de rastreo, ej. "TC-7K3P9Q". */
export const OrderCode = z.string().regex(/^TC-[A-Z0-9]{6}$/, "Código de pedido inválido");

export const Order = z.object({
  id: Id,
  code: OrderCode,
  status: OrderStatus,
  items: z.array(OrderItem).min(1),
  subtotalCop: Cop,
  shippingCop: Cop,
  discountCop: Cop,
  totalCop: Cop,
  paymentMethod: PaymentMethod,
  customer: Customer,
  shipping: ShippingAddress,
  utm: Utm.optional(),
  statusHistory: z.array(StatusChange).min(1),
  createdAt: IsoDate,
  /** (0.3.0, opcional) */
  fulfillmentMethod: FulfillmentMethod.optional(),
  /** (0.3.0, opcional) Retoma aplicada como descuento. */
  tradeInCode: z.string().optional(),
  /** (0.5.0, opcional) Pago en línea: estado del último intento. */
  payment: PaymentSummary.optional(),
  /** (0.16.0, opcional) Cupón aplicado (en mayúsculas). Su descuento va dentro de `discountCop`. */
  couponCode: z.string().optional(),
});

/** Instrucciones de pago que el front muestra tras crear el pedido. */
export const PaymentInstructions = z.discriminatedUnion("method", [
  z.object({ method: z.literal("wompi"), redirectUrl: z.url() }),
  z.object({ method: z.literal("mercadopago"), redirectUrl: z.url() }),
  z.object({
    method: z.literal("transferencia"),
    /** Texto con cuentas Nequi / Bre-B / Bancolombia. */
    instructions: z.string(),
    uploadProofUrl: z.string(),
  }),
  z.object({ method: z.literal("contraentrega"), instructions: z.string() }),
]);

export const CheckoutResponse = z.object({
  order: Order,
  payment: PaymentInstructions,
  /** Link wa.me con el resumen del pedido, para confirmar por WhatsApp. */
  whatsappUrl: z.url().optional(),
});

/** GET /v1/orders/track/:code — vista pública, sin datos personales completos. */
export const OrderTracking = z.object({
  code: OrderCode,
  status: OrderStatus,
  /** Sin `note` en la versión pública (las notas de la tienda solo van con el WhatsApp). */
  statusHistory: z.array(StatusChange),
  /** (0.15.0, opcional) Solo con el WhatsApp del pedido (`trackOrderDetail`). */
  items: z.array(OrderItem.pick({ productName: true, variantLabel: true, quantity: true })).optional(),
  /** (0.15.0, opcional) Solo con el WhatsApp del pedido. */
  totalCop: Cop.optional(),
  /** (0.15.0, opcional) Solo la ciudad, no la dirección; solo con el WhatsApp del pedido. */
  city: z.string().optional(),
  createdAt: IsoDate,
  /** (0.3.0, opcional) Con recoger_en_tienda, "enviado" significa "listo para recoger". */
  fulfillmentMethod: FulfillmentMethod.optional(),
  /** (0.5.0, opcional) Pago en línea: estado del último intento (para "reintentar pago"). */
  payment: PaymentSummary.optional(),
  /** (0.6.0, opcional) Para mostrar "subir comprobante" solo en pedidos por transferencia. */
  paymentMethod: PaymentMethod.optional(),
  /** (0.6.0, opcional) true si ya llegó un comprobante de pago. */
  hasPaymentProof: z.boolean().optional(),
  /**
   * (0.15.0, opcional) true en la versión pública (GET solo con el código): sin productos, total,
   * ciudad ni notas. Para verlos, pedir el WhatsApp del pedido y llamar `trackOrderDetail`.
   */
  detailHidden: z.boolean().optional(),
});

/** (0.15.0) POST /v1/orders/track/:code — el WhatsApp del pedido prueba que es el cliente. */
export const TrackOrderDetailRequest = z.object({ whatsapp: ColombianMobile });

// ---------------------------------------------------------------------------
// (0.6.0) Comprobante de pago por transferencia (WEB-14)
// ---------------------------------------------------------------------------

/** Tipos de archivo aceptados: foto o captura de pantalla, o el PDF que da el banco. */
export const PaymentProofMime = z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
/** Tamaño máximo del archivo (5 MB). */
export const PAYMENT_PROOF_MAX_BYTES = 5 * 1024 * 1024;

/**
 * POST /v1/orders/:code/payment-proof — cuerpo multipart/form-data:
 *   file      (obligatorio) el archivo, uno de PaymentProofMime, máximo PAYMENT_PROOF_MAX_BYTES
 *   whatsapp  (obligatorio) el mismo WhatsApp del pedido: prueba que es el cliente
 *   note      (opcional) ej. "Pagué desde la cuenta de mi esposo"
 * Este esquema valida los campos de texto (el archivo lo valida la API por tipo y tamaño).
 */
export const PaymentProofFields = z.object({
  whatsapp: ColombianMobile,
  note: z.string().trim().max(200).optional(),
});

/** Respuesta: el pedido pasa a "pago_en_revision" (si estaba "pendiente"). */
export const PaymentProofReceipt = z.object({
  code: OrderCode,
  status: OrderStatus,
  receivedAt: IsoDate,
});

/** Datos del comprobante para el panel (el archivo se descarga aparte, con sesión). */
export const PaymentProofInfo = z.object({
  contentType: PaymentProofMime,
  sizeBytes: z.number().int().positive(),
  uploadedAt: IsoDate,
  note: z.string().optional(),
});

// Tipos (mismo nombre que el esquema)
export type CartItem = z.output<typeof CartItem>;
export type Cart = z.output<typeof Cart>;
export type CartQuoteRequest = z.input<typeof CartQuoteRequest>;
export type QuotedLine = z.output<typeof QuotedLine>;
export type CartQuote = z.output<typeof CartQuote>;
export type PaymentMethod = z.output<typeof PaymentMethod>;
export type PaymentStatus = z.output<typeof PaymentStatus>;
export type PaymentSummary = z.output<typeof PaymentSummary>;
export type FulfillmentMethod = z.output<typeof FulfillmentMethod>;
export type ShippingZoneId = z.output<typeof ShippingZoneId>;
export type ShippingZone = z.output<typeof ShippingZone>;
export type OrderStatus = z.output<typeof OrderStatus>;
export type Customer = z.output<typeof Customer>;
export type ShippingAddress = z.output<typeof ShippingAddress>;
export type Utm = z.output<typeof Utm>;
export type CheckoutRequest = z.input<typeof CheckoutRequest>;
export type OrderItem = z.output<typeof OrderItem>;
export type StatusChange = z.output<typeof StatusChange>;
export type Order = z.output<typeof Order>;
export type PaymentInstructions = z.output<typeof PaymentInstructions>;
export type CheckoutResponse = z.output<typeof CheckoutResponse>;
export type OrderTracking = z.output<typeof OrderTracking>;
export type TrackOrderDetailRequest = z.input<typeof TrackOrderDetailRequest>;
export type PaymentProofMime = z.output<typeof PaymentProofMime>;
export type PaymentProofFields = z.input<typeof PaymentProofFields>;
export type PaymentProofReceipt = z.output<typeof PaymentProofReceipt>;
export type PaymentProofInfo = z.output<typeof PaymentProofInfo>;
