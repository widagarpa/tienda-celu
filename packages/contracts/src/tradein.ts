/**
 * Retoma (0.3.0): el cliente entrega su celular como parte de pago.
 *
 * Flujo:
 * 1. GET  /v1/trade-in/models          → modelos que recibimos y valor máximo por capacidad.
 * 2. POST /v1/trade-in/quote           → calculadora: valor estimado según el estado del equipo
 *                                         y, si elige un celular de la tienda, cuánto pagaría de diferencia.
 * 3. POST /v1/trade-in/requests        → formulario: deja la solicitud (código RT-XXXXXX) y elige
 *                                         valoración en línea (fotos por WhatsApp) o en la tienda,
 *                                         y si entrega el equipo en la tienda o se lo recogemos.
 * 4. La tienda revisa el equipo y hace la oferta final (panel admin).
 * 5. POST /v1/trade-in/requests/:code/decision → el cliente acepta o rechaza la oferta.
 * 6. Con la oferta aceptada, el código RT- se usa en el checkout (`tradeInCode`) como descuento.
 *
 * Los valores son ESTIMADOS: la oferta final la da la tienda al revisar el equipo.
 */
import { z } from "zod";
import { OperatingSystem } from "./catalog.ts";
import { Customer, PaymentMethod, ShippingAddress } from "./orders.ts";
import { Cop, Id, IsoDate, Pagination, Slug, paginated } from "./primitives.ts";

// ---------------------------------------------------------------------------
// Estado del equipo (preguntas del formulario)
// ---------------------------------------------------------------------------

export const TradeInScreen = z.enum(["perfecta", "rayones_leves", "rayones_marcados", "rota"]);
export const TradeInBody = z.enum(["perfecto", "marcas_leves", "golpes", "rota"]);

export const TradeInAnswers = z.object({
  /** ¿Enciende y funciona normal? Si no, solo se valora en la tienda. */
  turnsOn: z.boolean(),
  screen: TradeInScreen,
  /** Marco y tapa trasera. */
  body: TradeInBody,
  /** Salud de batería en %. Sin dato = "no sé" (se descuenta un poco). */
  batteryHealth: z.number().int().min(0).max(100).optional(),
  /** Face ID / huella. */
  biometricsWork: z.boolean(),
  camerasWork: z.boolean(),
  /** iCloud / cuenta de Google cerrada y equipo restablecido. Requisito para recibirlo. */
  accountRemoved: z.boolean(),
  hasBox: z.boolean().optional(),
  hasCharger: z.boolean().optional(),
});

export const TradeInDevice = z.object({
  phoneModelId: Id,
  storageGb: z.number().int().positive().max(2048),
});

// ---------------------------------------------------------------------------
// Catálogo de retoma y calculadora
// ---------------------------------------------------------------------------

export const TradeInModel = z.object({
  phoneModelId: Id,
  slug: Slug,
  brand: z.string(),
  name: z.string(),
  os: OperatingSystem.optional(),
  /** Valor máximo (equipo en perfecto estado) por capacidad. */
  storages: z.array(z.object({ storageGb: z.number().int().positive(), maxValueCop: Cop })).min(1),
});

export const TradeInModelListResponse = z.object({ items: z.array(TradeInModel) });

export const TradeInQuoteRequest = TradeInDevice.extend({
  answers: TradeInAnswers,
  /** Celular de la tienda que quiere llevarse: la calculadora muestra la diferencia a pagar. */
  targetVariantId: Id.optional(),
});

export const TradeInAdjustment = z.object({
  label: z.string(),
  /** Negativo = descuento sobre el valor base. */
  amountCop: z.number().int(),
});

export const TradeInQuote = z.object({
  /** false si no se puede valorar en línea (no enciende, cuenta sin cerrar, modelo no recibido). */
  acceptedOnline: z.boolean(),
  /** Por qué no se puede valorar en línea, en palabras del cliente. */
  reason: z.string().optional(),
  device: z.object({ phoneModelId: Id, name: z.string(), brand: z.string(), storageGb: z.number().int() }),
  baseValueCop: Cop,
  adjustments: z.array(TradeInAdjustment),
  /** Valor estimado (tope del rango). */
  estimateCop: Cop,
  /** Piso del rango estimado. */
  minEstimateCop: Cop,
  /** Calculadora de diferencia si llegó targetVariantId. */
  target: z
    .object({
      variantId: Id,
      productName: z.string(),
      variantLabel: z.string(),
      priceCop: Cop,
      /** Lo que pagaría con el valor estimado. */
      differenceCop: Cop,
      /** Lo que pagaría con el piso del rango. */
      maxDifferenceCop: Cop,
    })
    .optional(),
  disclaimer: z.string(),
  validUntil: IsoDate,
});

// ---------------------------------------------------------------------------
// Solicitud (formulario)
// ---------------------------------------------------------------------------

/** en_linea: con fotos y video por WhatsApp. en_tienda: el cliente va a la tienda a que lo revisen. */
export const TradeInValuationMode = z.enum(["en_linea", "en_tienda"]);
/** Cómo entrega el equipo: lo lleva a la tienda o se lo recogemos (p. ej. al entregar su compra). */
export const TradeInHandover = z.enum(["en_tienda", "domicilio"]);
export const TimeSlot = z.enum(["manana", "tarde"]);

export const TradeInStatus = z.enum([
  "recibida", // solicitud creada con valor estimado
  "en_revision", // la tienda está revisando fotos o el equipo
  "oferta_enviada", // hay oferta final esperando respuesta del cliente
  "aceptada", // el cliente aceptó: se puede usar como descuento
  "rechazada", // el cliente no aceptó o el equipo no se puede recibir
  "completada", // equipo recibido y valor aplicado / pagado
  "cancelada",
]);

export const TradeInCreateRequest = TradeInQuoteRequest.extend({
  customer: Customer,
  valuationMode: TradeInValuationMode,
  handover: TradeInHandover,
  /** Obligatoria si handover = domicilio. */
  pickupAddress: ShippingAddress.optional(),
  /** Día preferido (AAAA-MM-DD) para la visita a la tienda o la recogida. */
  preferredDate: z.iso.date().optional(),
  preferredTimeSlot: TimeSlot.optional(),
  /** IMEI (15 dígitos), opcional: *#06# en el teclado. */
  imei: z
    .string()
    .trim()
    .regex(/^\d{15}$/, "El IMEI tiene 15 dígitos (márcalo con *#06#)")
    .optional(),
  notes: z.string().trim().max(500).optional(),
  acceptsTerms: z.literal(true),
});

export const TradeInStatusChange = z.object({
  status: TradeInStatus,
  at: IsoDate,
  note: z.string().optional(),
});

/** Vista pública de la solicitud (sin datos personales). */
export const TradeInRequestView = z.object({
  code: z.string().regex(/^RT-[A-Z0-9]{6}$/),
  status: TradeInStatus,
  valuationMode: TradeInValuationMode,
  handover: TradeInHandover,
  device: z.object({ name: z.string(), brand: z.string(), storageGb: z.number().int() }),
  estimateCop: Cop,
  minEstimateCop: Cop,
  /** Oferta final de la tienda (cuando ya revisó el equipo). */
  finalOfferCop: Cop.optional(),
  preferredDate: z.iso.date().optional(),
  preferredTimeSlot: TimeSlot.optional(),
  statusHistory: z.array(TradeInStatusChange).min(1),
  /** Qué sigue, en palabras del cliente. */
  nextSteps: z.string(),
  createdAt: IsoDate,
  expiresAt: IsoDate,
});

export const TradeInCreateResponse = z.object({
  request: TradeInRequestView,
  /** Link wa.me para enviar fotos / coordinar la visita. */
  whatsappUrl: z.url(),
});

/** El cliente responde la oferta final. Se pide su WhatsApp para confirmar que es él. */
export const TradeInDecisionRequest = z.object({
  accept: z.boolean(),
  whatsapp: Customer.shape.whatsapp,
});

// ---------------------------------------------------------------------------
// Información de la tienda (recoger y valoración presencial)
// ---------------------------------------------------------------------------

export const StoreInfo = z.object({
  name: z.string(),
  /** WhatsApp internacional sin "+". Vacío si aún no está configurado. */
  whatsappNumber: z.string(),
  address: z.string(),
  city: z.string(),
  department: z.string(),
  /** Horario legible: "Lun a sáb 9:00 a. m. – 7:00 p. m.". */
  hours: z.string(),
  pickupEnabled: z.boolean(),
  tradeInEnabled: z.boolean(),
  /** Envío provisional (API-13 traerá zonas). */
  shipping: z.object({ flatCop: Cop, freeFromCop: Cop }),
  /** (0.5.0, opcional) Medios de pago activos hoy (wompi aparece cuando hay llaves configuradas). */
  paymentMethods: z.array(PaymentMethod).optional(),
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const TradeInPriceRow = z.object({
  phoneModelId: Id,
  modelName: z.string(),
  brand: z.string(),
  storages: z.array(z.object({ storageGb: z.number().int().positive(), baseValueCop: Cop, isActive: z.boolean() })),
});

export const TradeInPriceListResponse = z.object({ items: z.array(TradeInPriceRow) });

export const TradeInPriceUpdate = z.object({
  storages: z
    .array(z.object({ storageGb: z.number().int().positive().max(2048), baseValueCop: Cop, isActive: z.boolean().optional() }))
    .min(1)
    .max(10),
});

/** Reglas de la calculadora (porcentajes sobre el valor base). Editables por el admin. */
export const TradeInSettings = z.object({
  screen: z.object({ perfecta: z.number(), rayones_leves: z.number(), rayones_marcados: z.number(), rota: z.number() }),
  body: z.object({ perfecto: z.number(), marcas_leves: z.number(), golpes: z.number(), rota: z.number() }),
  /** Descuento si la batería está por debajo de batteryThreshold %. */
  batteryThreshold: z.number().int().min(0).max(100),
  lowBatteryPct: z.number(),
  unknownBatteryPct: z.number(),
  biometricsBrokenPct: z.number(),
  camerasBrokenPct: z.number(),
  noBoxPct: z.number(),
  noChargerPct: z.number(),
  /** Ancho del rango estimado (el piso es estimado × (1 − spread)). */
  rangeSpreadPct: z.number().min(0).max(50),
  /** Redondeo hacia abajo (COP). */
  roundToCop: z.number().int().min(1),
  quoteValidDays: z.number().int().min(1).max(60),
});

export const AdminTradeInListQuery = Pagination.extend({
  status: TradeInStatus.optional(),
  /** Código, nombre o WhatsApp. */
  q: z.string().trim().max(100).optional(),
});

export const AdminTradeInRequest = TradeInRequestView.extend({
  id: Id,
  phoneModelId: Id,
  customer: Customer,
  answers: TradeInAnswers,
  adjustments: z.array(TradeInAdjustment),
  pickupAddress: ShippingAddress.optional(),
  imei: z.string().optional(),
  notes: z.string().optional(),
  targetVariantId: Id.optional(),
  /** Pedido donde se aplicó como descuento. */
  orderCode: z.string().optional(),
  allowedNextStatuses: z.array(TradeInStatus),
});

export const AdminTradeInSummary = z.object({
  code: z.string(),
  status: TradeInStatus,
  valuationMode: TradeInValuationMode,
  handover: TradeInHandover,
  deviceName: z.string(),
  storageGb: z.number().int(),
  customerName: z.string(),
  customerWhatsapp: z.string(),
  estimateCop: Cop,
  finalOfferCop: Cop.optional(),
  preferredDate: z.iso.date().optional(),
  createdAt: IsoDate,
});

export const AdminTradeInListResponse = paginated(AdminTradeInSummary);

/** Cambiar estado y/o poner la oferta final (poner finalOfferCop pasa a "oferta_enviada"). */
export const AdminTradeInUpdate = z.object({
  status: TradeInStatus.optional(),
  finalOfferCop: Cop.optional(),
  note: z.string().trim().max(300).optional(),
});

// ---------------------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------------------

export const tradeInEndpoints = {
  store: { method: "GET", path: "/v1/store", response: StoreInfo },
  listModels: { method: "GET", path: "/v1/trade-in/models", response: TradeInModelListResponse },
  quote: { method: "POST", path: "/v1/trade-in/quote", body: TradeInQuoteRequest, response: TradeInQuote },
  createRequest: { method: "POST", path: "/v1/trade-in/requests", body: TradeInCreateRequest, response: TradeInCreateResponse },
  getRequest: { method: "GET", path: "/v1/trade-in/requests/:code", response: TradeInRequestView },
  decide: { method: "POST", path: "/v1/trade-in/requests/:code/decision", body: TradeInDecisionRequest, response: TradeInRequestView },

  adminList: { method: "GET", path: "/v1/admin/trade-in/requests", query: AdminTradeInListQuery, response: AdminTradeInListResponse },
  adminGet: { method: "GET", path: "/v1/admin/trade-in/requests/:code", response: AdminTradeInRequest },
  adminUpdate: { method: "PATCH", path: "/v1/admin/trade-in/requests/:code", body: AdminTradeInUpdate, response: AdminTradeInRequest },
  adminPrices: { method: "GET", path: "/v1/admin/trade-in/prices", response: TradeInPriceListResponse },
  adminSetPrices: { method: "PUT", path: "/v1/admin/trade-in/prices/:phoneModelId", body: TradeInPriceUpdate, response: TradeInPriceRow, role: "admin" },
  adminSettings: { method: "GET", path: "/v1/admin/trade-in/settings", response: TradeInSettings },
  adminSetSettings: { method: "PUT", path: "/v1/admin/trade-in/settings", body: TradeInSettings, response: TradeInSettings, role: "admin" },
} as const;

// Tipos
export type TradeInScreen = z.output<typeof TradeInScreen>;
export type TradeInBody = z.output<typeof TradeInBody>;
export type TradeInAnswers = z.output<typeof TradeInAnswers>;
export type TradeInModel = z.output<typeof TradeInModel>;
export type TradeInQuoteRequest = z.input<typeof TradeInQuoteRequest>;
export type TradeInQuote = z.output<typeof TradeInQuote>;
export type TradeInValuationMode = z.output<typeof TradeInValuationMode>;
export type TradeInHandover = z.output<typeof TradeInHandover>;
export type TradeInStatus = z.output<typeof TradeInStatus>;
export type TradeInCreateRequest = z.input<typeof TradeInCreateRequest>;
export type TradeInRequestView = z.output<typeof TradeInRequestView>;
export type TradeInCreateResponse = z.output<typeof TradeInCreateResponse>;
export type TradeInDecisionRequest = z.input<typeof TradeInDecisionRequest>;
export type StoreInfo = z.output<typeof StoreInfo>;
export type TradeInPriceRow = z.output<typeof TradeInPriceRow>;
export type TradeInPriceUpdate = z.input<typeof TradeInPriceUpdate>;
export type TradeInSettings = z.output<typeof TradeInSettings>;
export type AdminTradeInRequest = z.output<typeof AdminTradeInRequest>;
export type AdminTradeInSummary = z.output<typeof AdminTradeInSummary>;
export type AdminTradeInUpdate = z.input<typeof AdminTradeInUpdate>;
