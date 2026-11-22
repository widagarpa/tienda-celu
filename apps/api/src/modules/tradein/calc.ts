/**
 * Calculadora de retoma: valor estimado de un celular usado según su estado.
 * Lógica pura (sin base de datos) para poder probarla y explicarla al negocio.
 *
 *   estimado = valor base × (1 − Σ descuentos %)   (redondeado hacia abajo a roundToCop)
 *   piso     = estimado × (1 − rangeSpreadPct %)
 *
 * Los porcentajes se editan desde el panel (TradeInSettings). Los valores por defecto son
 * ILUSTRATIVOS: el negocio debe confirmarlos (BIZ-07).
 */
import { DEFAULT_TRADE_IN_PRICING, type TradeInAnswers, type TradeInSettings } from "@tienda-celu/contracts";

export const DEFAULT_TRADE_IN_SETTINGS: TradeInSettings = {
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
  // Regla del negocio (BIZ-07): se usa cuando hay precio nuevo de referencia.
  pricing: DEFAULT_TRADE_IN_PRICING,
};

/** Tope de descuento acumulado: un equipo que enciende nunca vale menos del 10 % de su base. */
const MAX_TOTAL_PCT = 90;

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

export type TradeInCalc = {
  acceptedOnline: boolean;
  reason?: string;
  adjustments: { label: string; amountCop: number }[];
  estimateCop: number;
  minEstimateCop: number;
};

export function calculateTradeIn(baseValueCop: number, a: TradeInAnswers, s: TradeInSettings): TradeInCalc {
  const pcts: { label: string; pct: number }[] = [];
  const add = (label: string, pct: number) => {
    if (pct > 0) pcts.push({ label, pct });
  };

  add(SCREEN_LABEL[a.screen], s.screen[a.screen]);
  add(BODY_LABEL[a.body], s.body[a.body]);
  if (a.batteryHealth === undefined) add("Salud de batería sin dato", s.unknownBatteryPct);
  else if (a.batteryHealth < s.batteryThreshold) add(`Batería al ${a.batteryHealth} %`, s.lowBatteryPct);
  if (!a.biometricsWork) add("Face ID / huella no funciona", s.biometricsBrokenPct);
  if (!a.camerasWork) add("Alguna cámara no funciona", s.camerasBrokenPct);
  if (a.hasBox === false) add("Sin caja", s.noBoxPct);
  if (a.hasCharger === false) add("Sin cargador", s.noChargerPct);

  const totalPct = Math.min(MAX_TOTAL_PCT, pcts.reduce((sum, p) => sum + p.pct, 0));
  const round = (n: number) => Math.max(0, Math.floor(n / s.roundToCop) * s.roundToCop);

  if (!a.turnsOn) {
    return {
      acceptedOnline: false,
      reason: "Si el equipo no enciende, lo valoramos en la tienda: tráelo y te damos la oferta en el momento.",
      adjustments: [{ label: "No enciende: se valora en la tienda", amountCop: -baseValueCop }],
      estimateCop: 0,
      minEstimateCop: 0,
    };
  }

  const estimateCop = round(baseValueCop * (1 - totalPct / 100));
  const minEstimateCop = round(estimateCop * (1 - s.rangeSpreadPct / 100));
  const adjustments = pcts.map((p) => ({ label: p.label, amountCop: -Math.round((baseValueCop * p.pct) / 100) }));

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
  return { acceptedOnline: true, adjustments, estimateCop, minEstimateCop };
}
