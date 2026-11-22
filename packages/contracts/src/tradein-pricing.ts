/**
 * (0.6.0) Regla de precio de la retoma (BIZ-07), compartida por la API y el front para que
 * los dos calculen exactamente igual. Función pura: sin base de datos ni fechas.
 *
 *   punto de partida = 100 − newPriceDiscountPct            (35 % menos que el nuevo → 65 %)
 *   %                = partida − Σ puntos por el estado     (puntos porcentuales del precio nuevo)
 *   estimado         = precio nuevo × % / 100               (redondeado hacia abajo)
 *   veredicto        = % ≤ 30 → no_comprable · % > 55 → comprable · en medio → revision_en_tienda
 *
 * Los puntos por defecto son una PROPUESTA: el negocio los ajusta en el panel (Retomas → Reglas).
 */
import type { TradeInAnswers, TradeInPricingRules, TradeInVerdict } from "./tradein.ts";

export const DEFAULT_TRADE_IN_PRICING: TradeInPricingRules = {
  newPriceDiscountPct: 35,
  rejectAtOrBelowPct: 30,
  buyAbovePct: 55,
  screen: { perfecta: 0, rayones_leves: 3, rayones_marcados: 8, rota: 20 },
  body: { perfecto: 0, marcas_leves: 3, golpes: 8, rota: 15 },
  battery: [
    { minPct: 90, points: 0 },
    { minPct: 85, points: 3 },
    { minPct: 80, points: 6 },
    { minPct: 0, points: 10 },
  ],
  unknownBatteryPoints: 5,
  openedPoints: 5,
  repairPoints: { pantalla: 8, bateria: 4, camara: 5, placa: 15, otra: 5 },
  partWarningPoints: { pantalla: 10, bateria: 6, camara: 6, otra: 5 },
  biometricsBrokenPoints: 15,
  camerasBrokenPoints: 15,
  noBoxPoints: 1,
  noChargerPoints: 0,
};

const SCREEN = {
  perfecta: "Pantalla perfecta",
  rayones_leves: "Pantalla con rayones leves",
  rayones_marcados: "Pantalla con rayones marcados",
  rota: "Pantalla rota o con manchas",
} as const;
const BODY = {
  perfecto: "Carcasa perfecta",
  marcas_leves: "Carcasa con marcas leves",
  golpes: "Carcasa con golpes",
  rota: "Tapa o marco roto",
} as const;
const REPAIR = {
  pantalla: "Pantalla cambiada",
  bateria: "Batería cambiada",
  camara: "Cámara cambiada",
  placa: "Reparación de placa",
  otra: "Otra reparación",
} as const;
const WARNING = {
  pantalla: "Aviso de pantalla no original",
  bateria: "Aviso de batería no original",
  camara: "Aviso de cámara no original",
  otra: "Aviso de otra pieza no original",
} as const;

export type TradeInPricing = {
  /** Valor máximo (equipo perfecto) = precio nuevo × partida. */
  baseValueCop: number;
  estimateCop: number;
  minEstimateCop: number;
  /** % del precio nuevo después de descontar los puntos. */
  percentOfNew: number;
  verdict: TradeInVerdict;
  /** Cada descuento en pesos (negativo), para mostrarle al cliente por qué. */
  adjustments: { label: string; amountCop: number }[];
  /** Explicación para el cliente si no es "comprable". */
  reason?: string;
};

export function priceTradeIn(
  newPriceCop: number,
  a: TradeInAnswers,
  rules: TradeInPricingRules = DEFAULT_TRADE_IN_PRICING,
  opts: { roundToCop?: number; rangeSpreadPct?: number } = {},
): TradeInPricing {
  const roundTo = Math.max(1, opts.roundToCop ?? 10_000);
  const spread = opts.rangeSpreadPct ?? 10;
  const round = (n: number) => Math.max(0, Math.floor(n / roundTo) * roundTo);
  const startPct = 100 - rules.newPriceDiscountPct;
  const baseValueCop = round((newPriceCop * startPct) / 100);

  const items: { label: string; points: number }[] = [];
  const add = (label: string, points: number) => {
    if (points > 0) items.push({ label, points });
  };
  add(SCREEN[a.screen], rules.screen[a.screen]);
  add(BODY[a.body], rules.body[a.body]);
  if (a.batteryHealth === undefined) add("Salud de batería sin dato", rules.unknownBatteryPoints);
  else {
    const tier = [...rules.battery].sort((x, y) => y.minPct - x.minPct).find((t) => a.batteryHealth! >= t.minPct);
    if (tier) add(`Batería al ${a.batteryHealth} %`, tier.points);
  }
  if (a.opened) add("Equipo abierto antes", rules.openedPoints);
  for (const r of new Set(a.repairs ?? [])) add(REPAIR[r], rules.repairPoints[r]);
  for (const w of new Set(a.partWarnings ?? [])) add(WARNING[w], rules.partWarningPoints[w]);
  if (!a.biometricsWork) add("Face ID / huella no funciona", rules.biometricsBrokenPoints);
  if (!a.camerasWork) add("Alguna cámara no funciona", rules.camerasBrokenPoints);
  if (a.hasBox === false) add("Sin caja", rules.noBoxPoints);
  if (a.hasCharger === false) add("Sin cargador", rules.noChargerPoints);

  const adjustments = items.map((i) => ({ label: i.label, amountCop: -Math.round((newPriceCop * i.points) / 100) }));

  if (!a.turnsOn) {
    return {
      baseValueCop,
      estimateCop: 0,
      minEstimateCop: 0,
      percentOfNew: 0,
      verdict: "revision_en_tienda",
      adjustments: [{ label: "No enciende: se valora en la tienda", amountCop: -baseValueCop }],
      reason: "Si el equipo no enciende, lo valoramos en la tienda: tráelo y te damos la oferta en el momento.",
    };
  }

  const percentOfNew = Math.max(0, startPct - items.reduce((s, i) => s + i.points, 0));
  const verdict: TradeInVerdict =
    percentOfNew <= rules.rejectAtOrBelowPct ? "no_comprable" : percentOfNew > rules.buyAbovePct ? "comprable" : "revision_en_tienda";
  const estimateCop = verdict === "no_comprable" ? 0 : round((newPriceCop * percentOfNew) / 100);
  const minEstimateCop = round(estimateCop * (1 - spread / 100));

  const reason =
    verdict === "no_comprable"
      ? "Por el estado que nos cuentas, no podemos recibir este equipo en retoma. Si quieres, tráelo y lo revisamos: a veces está mejor de lo que parece."
      : verdict === "revision_en_tienda"
        ? "Por su estado, este equipo necesita revisión en la tienda antes de darte una oferta. El valor de arriba es una guía."
        : !a.accountRemoved
          ? "Para recibir el equipo debes cerrar tu cuenta de iCloud o de Google y restablecerlo de fábrica. Si necesitas ayuda, lo hacemos contigo en la tienda."
          : undefined;

  return { baseValueCop, estimateCop, minEstimateCop, percentOfNew, verdict, adjustments, reason };
}

/** IMEI válido: 15 dígitos con dígito de control (Luhn). Descarta números inventados. */
export function isValidImei(imei: string): boolean {
  if (!/^\d{15}$/.test(imei)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(imei[14 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}
