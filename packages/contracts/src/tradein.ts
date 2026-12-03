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
import { Customer, PaymentMethod, ShippingAddress, ShippingZone } from "./orders.ts";
import { Cop, Id, IsoDate, Pagination, Slug, paginated } from "./primitives.ts";

// ---------------------------------------------------------------------------
// Estado del equipo (preguntas del formulario)
// ---------------------------------------------------------------------------

export const TradeInScreen = z.enum(["perfecta", "rayones_leves", "rayones_marcados", "rota"]);
/** (0.7.0) Reparaciones que le han hecho al equipo. */
export const TradeInRepair = z.enum(["pantalla", "bateria", "camara", "placa", "otra"]);
/**
 * (0.7.0) Avisos del fabricante por piezas no originales o desconocidas
 * (iPhone: Ajustes → General → Información; algunos Android en Ajustes → Batería / Pantalla).
 */
export const TradeInPartWarning = z.enum(["pantalla", "bateria", "camara", "otra"]);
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
  /** (0.7.0) ¿Lo han abierto alguna vez (técnico, cambio de pieza)? */
  opened: z.boolean().optional(),
  /** (0.7.0) Reparaciones hechas. Vacío = ninguna. */
  repairs: z.array(TradeInRepair).max(5).optional(),
  /** (0.7.0) Avisos de pieza no original que muestra el teléfono. Vacío = ninguno. */
  partWarnings: z.array(TradeInPartWarning).max(4).optional(),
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

/**
 * (0.7.0) Resultado de la regla del negocio sobre el % del precio nuevo:
 * - comprable: por encima de buyAbovePct (55 %): se puede valorar en línea.
 * - revision_en_tienda: entre rejectAtOrBelowPct y buyAbovePct (30–55 %), o si no enciende.
 * - no_comprable: en o por debajo de rejectAtOrBelowPct (30 %), o IMEI con reporte.
 */
export const TradeInVerdict = z.enum(["comprable", "revision_en_tienda", "no_comprable"]);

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
  /** (0.7.0, opcional) Precio de referencia del mismo modelo y capacidad nuevo. */
  newPriceCop: Cop.optional(),
  /** (0.7.0, opcional) Valor estimado como % del precio nuevo (65 = equipo perfecto). */
  percentOfNew: z.number().min(0).max(100).optional(),
  /** (0.7.0, opcional) ¿Se compra? Ver TradeInVerdict. */
  verdict: TradeInVerdict.optional(),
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
  /** Envío: flatCop es el domicilio más barato (desde 0.18.0); freeFromCop, el subtotal con envío gratis. */
  shipping: z.object({ flatCop: Cop, freeFromCop: Cop }),
  /** (0.18.0) Zonas de domicilio con su precio. Solo envíos locales. */
  shippingZones: z.array(ShippingZone).optional(),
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
  storages: z.array(
    z.object({
      storageGb: z.number().int().positive(),
      baseValueCop: Cop,
      isActive: z.boolean(),
      /**
       * (0.7.0, opcional) Precio de ese modelo y capacidad NUEVO. Con él, el valor base es
       * newPriceCop × (100 − newPriceDiscountPct) %. Si la tienda vende ese modelo nuevo, la API
       * puede usar el precio del catálogo.
       */
      newPriceCop: Cop.optional(),
    }),
  ),
});

export const TradeInPriceListResponse = z.object({ items: z.array(TradeInPriceRow) });

export const TradeInPriceUpdate = z.object({
  storages: z
    .array(
      z.object({
        storageGb: z.number().int().positive().max(2048),
        baseValueCop: Cop,
        isActive: z.boolean().optional(),
        /** (0.7.0) Precio nuevo de referencia. */
        newPriceCop: Cop.optional(),
      }),
    )
    .min(1)
    .max(10),
});

const Points = z.number().min(0).max(100);

/**
 * (0.7.0) Regla del negocio (BIZ-07): todo en PUNTOS PORCENTUALES del precio nuevo.
 *   % = (100 − newPriceDiscountPct) − Σ puntos          (equipo perfecto = 65 %)
 *   % ≤ rejectAtOrBelowPct (30) → no_comprable · % > buyAbovePct (55) → comprable · entre → revisión en tienda
 *   estimado = precio nuevo × % (redondeado hacia abajo a roundToCop)
 */
export const TradeInPricingRules = z.object({
  newPriceDiscountPct: z.number().min(0).max(90),
  rejectAtOrBelowPct: z.number().min(0).max(100),
  buyAbovePct: z.number().min(0).max(100),
  screen: z.object({ perfecta: Points, rayones_leves: Points, rayones_marcados: Points, rota: Points }),
  body: z.object({ perfecto: Points, marcas_leves: Points, golpes: Points, rota: Points }),
  /** Tramos de batería, de mayor a menor: se aplica el primero con batteryHealth ≥ minPct. */
  battery: z.array(z.object({ minPct: z.number().int().min(0).max(100), points: Points })).min(1).max(8),
  unknownBatteryPoints: Points,
  openedPoints: Points,
  repairPoints: z.object({ pantalla: Points, bateria: Points, camara: Points, placa: Points, otra: Points }),
  partWarningPoints: z.object({ pantalla: Points, bateria: Points, camara: Points, otra: Points }),
  biometricsBrokenPoints: Points,
  camerasBrokenPoints: Points,
  noBoxPoints: Points,
  noChargerPoints: Points,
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
  /** (0.7.0, opcional) Si está, la calculadora usa esta regla (sobre el precio nuevo) en vez de los % de arriba. */
  pricing: TradeInPricingRules.optional(),
});

/** (0.7.0) Estado de la consulta del IMEI. "reportado" = no se compra. */
export const ImeiCheckStatus = z.enum(["pendiente", "sin_reporte", "reportado"]);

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
  /** (0.7.0, opcional) Revisión del IMEI en imeicolombia.com.co (manual: el sitio no tiene API). */
  imeiCheck: z
    .object({
      status: ImeiCheckStatus,
      checkedAt: IsoDate.optional(),
      checkedBy: z.string().optional(),
    })
    .optional(),
  /** (0.7.0, opcional) Resultado de la regla al crear la solicitud. */
  verdict: TradeInVerdict.optional(),
  percentOfNew: z.number().min(0).max(100).optional(),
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
  /** (0.7.0) Resultado de consultar el IMEI. "reportado" pasa la solicitud a rechazada. */
  imeiCheck: ImeiCheckStatus.optional(),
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
export type TradeInRepair = z.output<typeof TradeInRepair>;
export type TradeInPartWarning = z.output<typeof TradeInPartWarning>;
export type TradeInVerdict = z.output<typeof TradeInVerdict>;
export type TradeInPricingRules = z.output<typeof TradeInPricingRules>;
export type ImeiCheckStatus = z.output<typeof ImeiCheckStatus>;
