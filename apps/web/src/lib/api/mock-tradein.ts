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
  city: "Medellín",
  department: "Antioquia",
  hours: "Lun a sáb 9:00 a. m. – 7:00 p. m.",
  pickupEnabled: true,
  tradeInEnabled: true,
  shipping: { flatCop: SHIPPING_FLAT_COP, freeFromCop: FREE_SHIPPING_FROM_COP },
};

/** Valor base (equipo perfecto) por modelo y capacidad. Ilustrativo. */
const BASE_VALUES: Record<string, Record<number, number>> = {
  pm_iphone13: { 128: 1_300_000, 256: 1_450_000 },
  pm_iphone15: { 128: 2_300_000, 256: 2_550_000 },
  pm_galaxya55: { 128: 750_000, 256: 850_000 },
  pm_redminote13: { 128: 350_000, 256: 420_000 },
};

const S = {
  screen: { perfecta: 0, rayones_leves: 5, rayones_marcados: 15, rota: 40 },
  body: { perfecto: 0, marcas_leves: 5, golpes: 15, rota: 30 },
  batteryThreshold: 80,
  lowBatteryPct: 10,
  unknownBatteryPct: 5,
  biometricsBrokenPct: 20,
  camerasBrokenPct: 25,
  noBoxPct: 3,
  noChargerPct: 0,
  rangeSpreadPct: 10,
  roundToCop: 10_000,
  quoteValidDays: 7,
};
const SCREEN_LABEL = {
  perfecta: "Pantalla perfecta",
  rayones_leves: "Pantalla con rayones leves",
  rayones_marcados: "Pantalla con rayones marcados",
  rota: "Pantalla rota o con manchas",
} as const;
const BODY_LABEL = {
  perfecto: "Carcasa perfecta",
  marcas_leves: "Carcasa con marcas leves",
  golpes: "Carcasa con golpes",
  rota: "Tapa o marco roto",
} as const;
const DISCLAIMER =
  "Valor estimado según lo que nos cuentas. La oferta final la damos al revisar el equipo (fotos por WhatsApp o en la tienda).";

const osOf = (brand: string) => (brand.toLowerCase() === "apple" ? "ios" : "android");

export function mockTradeInModels(): z.output<typeof TradeInModelListResponse> {
  return {
    items: phoneModels
      .filter((m) => BASE_VALUES[m.id])
      .map((m) => ({
        phoneModelId: m.id,
        slug: m.slug,
        brand: m.brand,
        name: m.name,
        os: osOf(m.brand),
        storages: Object.entries(BASE_VALUES[m.id]!).map(([gb, v]) => ({ storageGb: Number(gb), maxValueCop: v })),
      })),
  };
}

function calc(base: number, a: TradeInAnswers) {
  const pcts: { label: string; pct: number }[] = [];
  const add = (label: string, pct: number) => pct > 0 && pcts.push({ label, pct });
  add(SCREEN_LABEL[a.screen], S.screen[a.screen]);
  add(BODY_LABEL[a.body], S.body[a.body]);
  if (a.batteryHealth === undefined) add("Salud de batería sin dato", S.unknownBatteryPct);
  else if (a.batteryHealth < S.batteryThreshold) add(`Batería al ${a.batteryHealth} %`, S.lowBatteryPct);
  if (!a.biometricsWork) add("Face ID / huella no funciona", S.biometricsBrokenPct);
  if (!a.camerasWork) add("Alguna cámara no funciona", S.camerasBrokenPct);
  if (a.hasBox === false) add("Sin caja", S.noBoxPct);
  if (a.hasCharger === false) add("Sin cargador", S.noChargerPct);
  const round = (n: number) => Math.max(0, Math.floor(n / S.roundToCop) * S.roundToCop);
  if (!a.turnsOn) {
    return {
      acceptedOnline: false,
      reason: "Si el equipo no enciende, lo valoramos en la tienda: tráelo y te damos la oferta en el momento.",
      adjustments: [{ label: "No enciende: se valora en la tienda", amountCop: -base }],
      estimateCop: 0,
      minEstimateCop: 0,
    };
  }
  const totalPct = Math.min(90, pcts.reduce((s, p) => s + p.pct, 0));
  const estimateCop = round(base * (1 - totalPct / 100));
  const minEstimateCop = round(estimateCop * (1 - S.rangeSpreadPct / 100));
  const adjustments = pcts.map((p) => ({ label: p.label, amountCop: -Math.round((base * p.pct) / 100) }));
  if (!a.accountRemoved) {
    return {
      acceptedOnline: false,
      reason:
        "Para recibir el equipo debes cerrar tu cuenta de iCloud o de Google y restablecerlo de fábrica. Si necesitas ayuda, lo hacemos contigo en la tienda.",
      adjustments,
      estimateCop,
      minEstimateCop,
    };
  }
  return { acceptedOnline: true, reason: undefined, adjustments, estimateCop, minEstimateCop };
}

export function mockTradeInQuote(input: TradeInQuoteRequest): Result<TradeInQuote> {
  const req = TradeInQuoteRequestSchema.parse(input);
  const model = phoneModels.find((m) => m.id === req.phoneModelId);
  const base = BASE_VALUES[req.phoneModelId]?.[req.storageGb];
  if (!model || base === undefined) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Aún no recibimos ese modelo o capacidad. Escríbenos por WhatsApp." } };
  }
  const c = calc(base, req.answers);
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
      ...c,
      device: { phoneModelId: model.id, name: model.name, brand: model.brand, storageGb: req.storageGb },
      baseValueCop: base,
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
