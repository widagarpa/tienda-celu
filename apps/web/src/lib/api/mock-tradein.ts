import "server-only";
import { randomInt } from "node:crypto";
import {
  TradeInCreateRequest as TradeInCreateRequestSchema,
  TradeInDecisionRequest as TradeInDecisionRequestSchema,
  TradeInQuoteRequest as TradeInQuoteRequestSchema,
  type ApiError,
  type StoreInfo,
  type TradeInAnswers,
  type TradeInCreateRequest,
  type TradeInCreateResponse,
  type TradeInDecisionRequest,
  TradeInModelListResponse,
  DEFAULT_TRADE_IN_PRICING,
  priceTradeIn,
  isValidImei,
  type TradeInQuote,
  type TradeInQuoteRequest,
  type TradeInRequestView,
  type TradeInStatus,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { phoneModels, products } from "@tienda-celu/contracts/fixtures";
import { STORE_WHATSAPP, whatsappLink } from "@/lib/whatsapp";
import { FREE_SHIPPING_FROM_COP, SHIPPING_FLAT_COP } from "./shipping";

/**
 * Retoma en memoria (solo modo mock). Replica la calculadora de la API
 * (apps/api/src/modules/tradein/calc.ts) con sus valores por defecto ILUSTRATIVOS (BIZ-07).
 * No se importa el código de la API: cada app es dueña de su carpeta.
 */
type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError["error"] };

export const mockStore: StoreInfo = {
  name: "Tienda Celu",
  whatsappNumber: STORE_WHATSAPP,
  address: "Dirección de ejemplo (configurar STORE_ADDRESS)",
  city: "Pereira",
  department: "Risaralda",
  hours: "Lun a sáb 9:00 a. m. – 7:00 p. m.",
  pickupEnabled: true,
  tradeInEnabled: true,
  shipping: { flatCop: SHIPPING_FLAT_COP, freeFromCop: FREE_SHIPPING_FROM_COP },
  shippingZones: [
    { id: "pereira", name: "Pereira (perímetro urbano) y Cuba", priceCop: 5000 },
    { id: "dosquebradas", name: "Dosquebradas y Parque Industrial", priceCop: 10000 },
    { id: "cercanias", name: "Galicia, Cerritos y Santa Rosa", priceCop: 15000 },
  ],
};

/**
 * Precio del teléfono NUEVO por modelo y capacidad (ilustrativo). La regla del negocio (contrato
 * 0.6.0, priceTradeIn) parte de este precio menos 35 % y resta puntos según el estado.
 */
const NEW_PRICES: Record<string, Record<number, number>> = {
  pm_iphone13: { 128: 2_600_000, 256: 2_900_000 },
  pm_iphone15: { 128: 3_900_000, 256: 4_400_000 },
  pm_galaxya55: { 128: 1_450_000, 256: 1_599_000 },
  pm_redminote13: { 128: 650_000, 256: 780_000 },
};

const S = { rangeSpreadPct: 10, roundToCop: 10_000, quoteValidDays: 7 };
const RULES = DEFAULT_TRADE_IN_PRICING;
const DISCLAIMER =
  "Valor estimado según lo que nos cuentas. La oferta final la damos al revisar el equipo (fotos por WhatsApp o en la tienda).";

const osOf = (brand: string) => (brand.toLowerCase() === "apple" ? "ios" : "android");
const maxValue = (newPrice: number) => Math.floor((newPrice * (100 - RULES.newPriceDiscountPct)) / 100 / S.roundToCop) * S.roundToCop;

export function mockTradeInModels(): z.output<typeof TradeInModelListResponse> {
  return {
    items: phoneModels
      .filter((m) => NEW_PRICES[m.id])
      .map((m) => ({
        phoneModelId: m.id,
        slug: m.slug,
        brand: m.brand,
        name: m.name,
        os: osOf(m.brand),
        storages: Object.entries(NEW_PRICES[m.id]!).map(([gb, v]) => ({ storageGb: Number(gb), maxValueCop: maxValue(v) })),
      })),
  };
}

function calc(newPrice: number, a: TradeInAnswers) {
  const r = priceTradeIn(newPrice, a, RULES, { roundToCop: S.roundToCop, rangeSpreadPct: S.rangeSpreadPct });
  return { ...r, acceptedOnline: r.verdict === "comprable" && a.accountRemoved };
}

export function mockTradeInQuote(input: TradeInQuoteRequest): Result<TradeInQuote> {
  const req = TradeInQuoteRequestSchema.parse(input);
  const model = phoneModels.find((m) => m.id === req.phoneModelId);
  const newPrice = NEW_PRICES[req.phoneModelId]?.[req.storageGb];
  if (!model || newPrice === undefined) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Aún no recibimos ese modelo o capacidad. Escríbenos por WhatsApp." } };
  }
  const c = calc(newPrice, req.answers);
  let target: TradeInQuote["target"];
  if (req.targetVariantId) {
    const p = products.find((x) => x.variants.some((v) => v.id === req.targetVariantId));
    const v = p?.variants.find((x) => x.id === req.targetVariantId);
    if (p && v) {
      target = {
        variantId: v.id,
        productName: p.name,
        variantLabel: v.label,
        priceCop: v.priceCop,
        differenceCop: Math.max(0, v.priceCop - c.estimateCop),
        maxDifferenceCop: Math.max(0, v.priceCop - c.minEstimateCop),
      };
    }
  }
  return {
    ok: true,
    data: {
      acceptedOnline: c.acceptedOnline,
      reason: c.reason,
      adjustments: c.adjustments,
      estimateCop: c.estimateCop,
      minEstimateCop: c.minEstimateCop,
      newPriceCop: newPrice,
      percentOfNew: c.percentOfNew,
      verdict: c.verdict,
      device: { phoneModelId: model.id, name: model.name, brand: model.brand, storageGb: req.storageGb },
      baseValueCop: c.baseValueCop,
      target,
      disclaimer: DISCLAIMER,
      validUntil: new Date(Date.now() + S.quoteValidDays * 864e5).toISOString(),
    },
  };
}

// ---------------------------------------------------------------------------
// Solicitudes (en memoria del servidor de desarrollo)
// ---------------------------------------------------------------------------

type Stored = { view: TradeInRequestView; whatsapp: string; usedInOrder?: string };
const requests = new Map<string, Stored>();
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function nextStepsFor(v: TradeInRequestView): string {
  const store = `${mockStore.name}: ${mockStore.address}, ${mockStore.city}. ${mockStore.hours}.`;
  switch (v.status) {
    case "recibida":
      return v.valuationMode === "en_linea"
        ? "Envíanos por WhatsApp fotos de la pantalla, la parte de atrás y la batería (Ajustes → Batería). Te respondemos con la oferta final."
        : `Trae el equipo a la tienda para revisarlo y darte la oferta final. ${store}`;
    case "en_revision":
      return "Estamos revisando tu equipo. Te escribimos por WhatsApp con la oferta final.";
    case "oferta_enviada":
      return "Ya tienes una oferta final. Acéptala o recházala aquí abajo.";
    case "aceptada":
      return "¡Listo! Usa este código en el checkout para descontarlo de tu compra.";
    case "rechazada":
      return "Esta retoma quedó cerrada. Si cambias de opinión, haz una nueva solicitud.";
    case "completada":
      return "Recibimos tu equipo y aplicamos el valor. ¡Gracias!";
    default:
      return "Esta solicitud fue cancelada.";
  }
}

export function mockCreateTradeIn(input: TradeInCreateRequest): Result<TradeInCreateResponse> {
  const req = TradeInCreateRequestSchema.parse(input);
  const q = mockTradeInQuote(req);
  if (!q.ok) return q;
  if (q.data.verdict === "no_comprable") {
    return { ok: false, error: { code: "CONFLICT", message: "Por el estado del equipo no podemos recibirlo en retoma. Escríbenos si quieres que lo revisemos." } };
  }
  if (q.data.verdict === "revision_en_tienda" && req.valuationMode === "en_linea") {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Este equipo se valora en la tienda. Elige “Lo llevo a la tienda”." } };
  }
  if (req.imei && !isValidImei(req.imei)) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Ese IMEI no es válido. Márcalo con *#06# y cópialo completo." } };
  }
  if (req.handover === "domicilio" && !req.pickupAddress) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Escribe la dirección donde recogemos el equipo." } };
  }
  let code: string;
  do code = "RT-" + Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  while (requests.has(code));
  const now = new Date().toISOString();
  const view: TradeInRequestView = {
    code,
    status: "recibida",
    valuationMode: req.valuationMode,
    handover: req.handover,
    device: { name: q.data.device.name, brand: q.data.device.brand, storageGb: req.storageGb },
    estimateCop: q.data.estimateCop,
    minEstimateCop: q.data.minEstimateCop,
    preferredDate: req.preferredDate,
    preferredTimeSlot: req.preferredTimeSlot,
    statusHistory: [{ status: "recibida", at: now, note: "Solicitud recibida en la tienda en línea" }],
    nextSteps: "",
    createdAt: now,
    expiresAt: q.data.validUntil,
  };
  view.nextSteps = nextStepsFor(view);
  requests.set(code, { view, whatsapp: req.customer.whatsapp });
  const text = [
    `¡Hola! Hice la solicitud de retoma *${code}*.`,
    `Equipo: ${view.device.name} ${view.device.storageGb} GB`,
    `Valor estimado: hasta ${view.estimateCop.toLocaleString("es-CO")} COP`,
    req.valuationMode === "en_linea" ? "Les envío las fotos por aquí." : "Quiero llevarlo a la tienda para que lo revisen.",
  ].join("\n");
  return { ok: true, data: { request: view, whatsappUrl: whatsappLink(text) } };
}

export function mockGetTradeIn(code: string): TradeInRequestView | null {
  return requests.get(code.toUpperCase())?.view ?? null;
}

export function mockDecideTradeIn(code: string, d: TradeInDecisionRequest): Result<TradeInRequestView> {
  const r = requests.get(code.toUpperCase());
  if (!r) return { ok: false, error: { code: "NOT_FOUND", message: "No encontramos esa retoma." } };
  if (r.whatsapp !== TradeInDecisionRequestSchema.parse(d).whatsapp) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Ese WhatsApp no coincide con el de la solicitud." } };
  }
  if (r.view.status !== "oferta_enviada") {
    return { ok: false, error: { code: "CONFLICT", message: "Esta retoma todavía no tiene una oferta para responder." } };
  }
  const status: TradeInStatus = d.accept ? "aceptada" : "rechazada";
  r.view = {
    ...r.view,
    status,
    statusHistory: [...r.view.statusHistory, { status, at: new Date().toISOString() }],
  };
  r.view.nextSteps = nextStepsFor(r.view);
  return { ok: true, data: r.view };
}

/** Para el checkout del mock: retoma aceptada y sin usar, del mismo WhatsApp. */
export function mockUsableTradeIn(code: string): { ok: true; value: number; whatsapp: string } | { ok: false; error: string } {
  const r = requests.get(code.trim().toUpperCase());
  if (!r) return { ok: false, error: "No encontramos esa retoma. Revisa el código RT-." };
  if (r.view.status !== "aceptada" || r.view.finalOfferCop === undefined) {
    return { ok: false, error: "Esa retoma todavía no tiene una oferta aceptada." };
  }
  if (r.usedInOrder) return { ok: false, error: "Esa retoma ya se usó en otro pedido." };
  return { ok: true, value: r.view.finalOfferCop, whatsapp: r.whatsapp };
}

export function mockMarkTradeInUsed(code: string, orderCode: string) {
  const r = requests.get(code.trim().toUpperCase());
  if (r) r.usedInOrder = orderCode;
}
