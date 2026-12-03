/** Retoma (0.3.0): catálogo de valores, calculadora, formulario, decisión del cliente y panel. */
import { randomInt } from "node:crypto";
import { Prisma, type PrismaClient, type TradeInStatus } from "@prisma/client";
import {
  ShippingAddress,
  TradeInAnswers,
  TradeInSettings as TradeInSettingsSchema,
  type AdminTradeInRequest,
  type AdminTradeInSummary,
  type StoreInfo,
  type TradeInCreateResponse,
  type TradeInModel,
  type TradeInPriceRow,
  type TradeInQuote,
  type TradeInRequestView,
  type TradeInSettings,
  type AdminTradeInListQuery as AdminTradeInListQuerySchema,
  type AdminTradeInUpdate as AdminTradeInUpdateSchema,
  type TradeInCreateRequest as TradeInCreateRequestSchema,
  type TradeInDecisionRequest as TradeInDecisionRequestSchema,
  type TradeInPriceUpdate as TradeInPriceUpdateSchema,
  type TradeInQuoteRequest as TradeInQuoteRequestSchema,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import type { Config } from "../../config.ts";
import { AppError, badRequest, conflict, notFound } from "../../errors.ts";
import { formatCop } from "../../lib/format.ts";
import { osFromBrand } from "../catalog/mappers.ts";
import { SHIPPING_ZONES, pickupEnabled } from "../orders/service.ts";
import { enabledPaymentMethods } from "../payments/service.ts";
import { DEFAULT_TRADE_IN_SETTINGS, calculateTradeIn } from "./calc.ts";
import { isValidImei, priceTradeIn } from "@tienda-celu/contracts";

type Db = PrismaClient | Prisma.TransactionClient;
type QuoteInput = z.output<typeof TradeInQuoteRequestSchema>;
type CreateInput = z.output<typeof TradeInCreateRequestSchema>;
type DecisionInput = z.output<typeof TradeInDecisionRequestSchema>;
type AdminListQuery = z.output<typeof AdminTradeInListQuerySchema>;
type AdminUpdateInput = z.output<typeof AdminTradeInUpdateSchema>;
type PriceUpdateInput = z.output<typeof TradeInPriceUpdateSchema>;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newTradeInCode = () =>
  "RT-" + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

const DISCLAIMER =
  "Valor estimado según lo que nos cuentas. La oferta final la damos al revisar el equipo. Para recibirlo verificamos que el IMEI no esté reportado y pedimos la cédula del titular.";

const STATUS_LABEL: Record<TradeInStatus, string> = {
  recibida: "Recibida",
  en_revision: "En revisión",
  oferta_enviada: "Oferta enviada",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  completada: "Completada",
  cancelada: "Cancelada",
};

const TRANSITIONS: Record<TradeInStatus, TradeInStatus[]> = {
  recibida: ["en_revision", "oferta_enviada", "rechazada", "cancelada"],
  en_revision: ["oferta_enviada", "rechazada", "cancelada"],
  oferta_enviada: ["aceptada", "rechazada", "en_revision", "cancelada"],
  aceptada: ["completada", "cancelada"],
  rechazada: [],
  completada: [],
  cancelada: [],
};

// ---------------------------------------------------------------------------
// Tienda
// ---------------------------------------------------------------------------

export function storeInfo(config: Config): StoreInfo {
  return {
    name: config.store.name,
    whatsappNumber: config.store.whatsappNumber,
    address: config.store.address || "Dirección por confirmar",
    city: config.store.city,
    department: config.store.department,
    hours: config.store.hours,
    pickupEnabled: pickupEnabled(config),
    tradeInEnabled: config.store.tradeInEnabled,
    shipping: { flatCop: SHIPPING_ZONES[0]!.priceCop, freeFromCop: config.shipping.freeFromCop },
    shippingZones: SHIPPING_ZONES.map(({ id, name, priceCop }) => ({ id, name, priceCop })),
    paymentMethods: enabledPaymentMethods(config),
  };
}

// ---------------------------------------------------------------------------
// Reglas y valores
// ---------------------------------------------------------------------------

export async function getSettings(db: Db): Promise<TradeInSettings> {
  const row = await db.tradeInSettings.findUnique({ where: { id: "default" } });
  const parsed = TradeInSettingsSchema.safeParse(row?.data);
  return parsed.success ? parsed.data : DEFAULT_TRADE_IN_SETTINGS;
}

export async function setSettings(db: Db, data: TradeInSettings): Promise<TradeInSettings> {
  await db.tradeInSettings.upsert({ where: { id: "default" }, create: { id: "default", data }, update: { data } });
  return data;
}

export async function listTradeInModels(db: Db): Promise<TradeInModel[]> {
  const settings = await getSettings(db);
  const models = await db.phoneModel.findMany({
    where: { tradeInPrices: { some: { isActive: true } } },
    include: { tradeInPrices: { where: { isActive: true }, orderBy: { storageGb: "asc" } } },
    orderBy: [{ brand: "asc" }, { releaseYear: { sort: "desc", nulls: "last" } }, { name: "asc" }],
  });
  return models.map((m) => ({
    phoneModelId: m.id,
    slug: m.slug,
    brand: m.brand,
    name: m.name,
    os: m.os ?? osFromBrand(m.brand),
    storages: m.tradeInPrices.map((p) => ({
      storageGb: p.storageGb,
      maxValueCop:
        settings.pricing && p.newPriceCop
          ? roundDown((p.newPriceCop * (100 - settings.pricing.newPriceDiscountPct)) / 100, settings.roundToCop)
          : p.baseValueCop,
    })),
  }));
}

const roundDown = (n: number, to: number) => Math.max(0, Math.floor(n / to) * to);

/**
 * Precio NUEVO de referencia (BIZ-07): el de la tabla de retoma; si no hay, el más barato de ese
 * modelo y capacidad nuevo en el catálogo de la tienda (atributo capacidad "128 GB").
 */
async function newPriceFor(db: Db, phoneModelId: string, storageGb: number, fromTable: number | null): Promise<number | undefined> {
  if (fromTable) return fromTable;
  const variants = await db.variant.findMany({
    where: { isActive: true, conditionType: "nuevo", product: { isActive: true, phoneModelId } },
    select: { priceCop: true, attributes: true },
  });
  const prices = variants
    .filter((v) => {
      const cap = (v.attributes as Record<string, unknown> | null)?.capacidad;
      return typeof cap === "string" && cap.replace(/\s/g, "").toUpperCase() === `${storageGb}GB`;
    })
    .map((v) => v.priceCop);
  return prices.length ? Math.min(...prices) : undefined;
}

async function priceFor(db: Db, phoneModelId: string, storageGb: number) {
  const model = await db.phoneModel.findFirst({ where: { OR: [{ id: phoneModelId }, { slug: phoneModelId }] } });
  if (!model) throw notFound("No conocemos ese modelo de celular.");
  const price = await db.tradeInPrice.findUnique({
    where: { phoneModelId_storageGb: { phoneModelId: model.id, storageGb } },
  });
  if (!price || !price.isActive) {
    throw notFound(
      `Por ahora no recibimos el ${model.name} de ${storageGb} GB en retoma. Escríbenos por WhatsApp y lo revisamos.`,
    );
  }
  return { model, baseValueCop: price.baseValueCop, newPriceCop: price.newPriceCop };
}

// ---------------------------------------------------------------------------
// Calculadora (POST /v1/trade-in/quote)
// ---------------------------------------------------------------------------

export async function quoteTradeIn(db: Db, req: QuoteInput): Promise<TradeInQuote> {
  const [price, settings] = await Promise.all([priceFor(db, req.phoneModelId, req.storageGb), getSettings(db)]);
  const { model } = price;
  const newPriceCop = await newPriceFor(db, model.id, req.storageGb, price.newPriceCop);

  // Regla del negocio (BIZ-07, sobre el precio nuevo) cuando está configurada y hay precio nuevo;
  // si no, la calculadora anterior sobre el valor base de la tabla.
  let calc: { acceptedOnline: boolean; reason?: string; adjustments: { label: string; amountCop: number }[]; estimateCop: number; minEstimateCop: number };
  let baseValueCop = price.baseValueCop;
  let rule: Pick<TradeInQuote, "newPriceCop" | "percentOfNew" | "verdict"> = {};
  if (settings.pricing && newPriceCop) {
    const p = priceTradeIn(newPriceCop, req.answers, settings.pricing, {
      roundToCop: settings.roundToCop,
      rangeSpreadPct: settings.rangeSpreadPct,
    });
    baseValueCop = p.baseValueCop;
    calc = {
      acceptedOnline: p.verdict === "comprable" && req.answers.turnsOn && req.answers.accountRemoved,
      reason: p.reason,
      adjustments: p.adjustments,
      estimateCop: p.estimateCop,
      minEstimateCop: p.minEstimateCop,
    };
    rule = { newPriceCop, percentOfNew: p.percentOfNew, verdict: p.verdict };
  } else {
    calc = calculateTradeIn(price.baseValueCop, req.answers, settings);
  }

  let target: TradeInQuote["target"];
  if (req.targetVariantId) {
    const v = await db.variant.findFirst({
      where: { id: req.targetVariantId, isActive: true, product: { isActive: true } },
      include: { product: { select: { name: true } } },
    });
    if (!v) throw notFound("El celular que elegiste ya no está disponible.");
    target = {
      variantId: v.id,
      productName: v.product.name,
      variantLabel: v.label,
      priceCop: v.priceCop,
      differenceCop: Math.max(0, v.priceCop - calc.estimateCop),
      maxDifferenceCop: Math.max(0, v.priceCop - calc.minEstimateCop),
    };
  }

  return {
    acceptedOnline: calc.acceptedOnline,
    reason: calc.reason,
    device: { phoneModelId: model.id, name: model.name, brand: model.brand, storageGb: req.storageGb },
    baseValueCop,
    adjustments: calc.adjustments,
    estimateCop: calc.estimateCop,
    minEstimateCop: calc.minEstimateCop,
    target,
    ...rule,
    disclaimer: DISCLAIMER,
    validUntil: new Date(Date.now() + settings.quoteValidDays * 86_400_000).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Formulario (POST /v1/trade-in/requests)
// ---------------------------------------------------------------------------

const viewInclude = {
  phoneModel: { select: { name: true, brand: true } },
  statusHistory: { orderBy: [{ at: "asc" }, { id: "asc" }] },
  order: { select: { code: true } },
} satisfies Prisma.TradeInRequestInclude;
type Row = Prisma.TradeInRequestGetPayload<{ include: typeof viewInclude }>;

function nextSteps(r: Row, config: Config): string {
  const store = `${config.store.name}: ${config.store.address || "dirección por confirmar"}, ${config.store.city}. ${config.store.hours}.`;
  const when = r.preferredDate ? ` el ${r.preferredDate}${r.preferredTimeSlot ? ` en la ${r.preferredTimeSlot === "manana" ? "mañana" : "tarde"}` : ""}` : "";
  switch (r.status) {
    case "recibida":
      return r.valuationMode === "en_linea"
        ? `Envíanos por WhatsApp, con tu código ${r.code}, fotos del frente, la espalda y los bordes del equipo y una captura de la salud de batería. Te respondemos con la oferta final.`
        : `Te esperamos${when} en ${store} Trae el equipo, tu cédula y el código ${r.code}. La revisión toma unos 15 minutos.`;
    case "en_revision":
      return "Estamos revisando tu equipo. Te avisamos por WhatsApp apenas tengamos la oferta final.";
    case "oferta_enviada":
      return `Te ofrecemos ${formatCop(r.finalOfferCop ?? 0)} por tu equipo. Acepta o rechaza la oferta aquí o por WhatsApp.`;
    case "aceptada":
      return r.order
        ? `Oferta aplicada como descuento en tu pedido ${r.order.code}.`
        : `¡Listo! Usa el código ${r.code} al comprar para descontar ${formatCop(r.finalOfferCop ?? 0)}. ${
            r.handover === "domicilio"
              ? "Recogemos el equipo en tu dirección cuando te entreguemos la compra."
              : `Entrega el equipo en ${store}`
          }`;
    case "rechazada":
      return "La oferta no siguió adelante. Si cambias de opinión, puedes hacer una nueva cotización.";
    case "completada":
      return "Retoma completada. ¡Gracias por confiar en nosotros!";
    case "cancelada":
      return "Solicitud cancelada.";
  }
}

function toView(r: Row, config: Config): TradeInRequestView {
  return {
    code: r.code,
    status: r.status,
    valuationMode: r.valuationMode,
    handover: r.handover,
    device: { name: r.phoneModel.name, brand: r.phoneModel.brand, storageGb: r.storageGb },
    estimateCop: r.estimateCop,
    minEstimateCop: r.minEstimateCop,
    finalOfferCop: r.finalOfferCop ?? undefined,
    preferredDate: r.preferredDate ?? undefined,
    preferredTimeSlot: r.preferredTimeSlot ?? undefined,
    statusHistory: r.statusHistory.map((h) => ({ status: h.status, at: h.at.toISOString(), note: h.note ?? undefined })),
    nextSteps: nextSteps(r, config),
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
  };
}

function whatsappUrl(config: Config, r: Row): string {
  const text = [
    `¡Hola! Hice la solicitud de retoma *${r.code}*.`,
    `Equipo: ${r.phoneModel.name} de ${r.storageGb} GB`,
    `Valor estimado: ${formatCop(r.minEstimateCop)} – ${formatCop(r.estimateCop)}`,
    r.valuationMode === "en_linea"
      ? "Les envío las fotos del equipo para la oferta final."
      : `Quiero llevarlo a la tienda${r.preferredDate ? ` el ${r.preferredDate}` : ""} para la valoración.`,
  ].join("\n");
  const base = config.store.whatsappNumber ? `https://wa.me/${config.store.whatsappNumber}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

export async function createTradeInRequest(db: PrismaClient, config: Config, req: CreateInput): Promise<TradeInCreateResponse> {
  if (!config.store.tradeInEnabled) throw badRequest("La retoma no está disponible en este momento.");
  if (req.handover === "domicilio" && !req.pickupAddress) {
    throw badRequest("Indica la dirección donde recogemos el equipo.", { field: "pickupAddress" });
  }
  if (req.valuationMode === "en_tienda" && req.handover === "domicilio") {
    throw badRequest("Para la valoración en la tienda trae el equipo tú mismo, o elige valoración en línea con recogida a domicilio.", {
      field: "handover",
    });
  }
  if (req.imei && !isValidImei(req.imei)) {
    throw badRequest("Ese IMEI no es válido. Márcalo con *#06# y cópialo tal cual (15 dígitos).", { field: "imei" });
  }
  const quote = await quoteTradeIn(db, req);
  if (!quote.acceptedOnline && req.valuationMode === "en_linea") {
    throw badRequest(`${quote.reason} Elige valoración en la tienda.`, { field: "valuationMode" });
  }
  const settings = await getSettings(db);

  for (let attempt = 1; ; attempt++) {
    try {
      const row = await db.$transaction(async (tx) => {
        const customer = await tx.customer.upsert({
          where: { whatsapp: req.customer.whatsapp },
          create: { whatsapp: req.customer.whatsapp, name: req.customer.name, email: req.customer.email },
          update: { name: req.customer.name, ...(req.customer.email ? { email: req.customer.email } : {}) },
        });
        return tx.tradeInRequest.create({
          data: {
            code: newTradeInCode(),
            valuationMode: req.valuationMode,
            handover: req.handover,
            phoneModelId: quote.device.phoneModelId,
            storageGb: req.storageGb,
            answers: req.answers,
            adjustments: quote.adjustments,
            baseValueCop: quote.baseValueCop,
            estimateCop: quote.estimateCop,
            minEstimateCop: quote.minEstimateCop,
            verdict: quote.verdict,
            percentOfNew: quote.percentOfNew,
            newPriceCop: quote.newPriceCop,
            targetVariantId: req.targetVariantId,
            imei: req.imei,
            imeiCheckStatus: req.imei ? "pendiente" : null,
            notes: req.notes,
            customerId: customer.id,
            customerName: req.customer.name,
            customerWhatsapp: req.customer.whatsapp,
            customerEmail: req.customer.email,
            pickupAddress: req.handover === "domicilio" && req.pickupAddress ? req.pickupAddress : Prisma.DbNull,
            preferredDate: req.preferredDate,
            preferredTimeSlot: req.preferredTimeSlot,
            expiresAt: new Date(Date.now() + settings.quoteValidDays * 86_400_000),
            statusHistory: {
              create: {
                status: "recibida",
                note: `Valor estimado ${formatCop(quote.minEstimateCop)} – ${formatCop(quote.estimateCop)}`,
              },
            },
          },
          include: viewInclude,
        });
      });
      return { request: toView(row, config), whatsappUrl: whatsappUrl(config, row) };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 3) continue;
      throw e;
    }
  }
}

const codeOf = (raw: string) => raw.trim().toUpperCase();

export async function getTradeInView(db: Db, config: Config, rawCode: string): Promise<TradeInRequestView | null> {
  const code = codeOf(rawCode);
  if (!/^RT-[A-Z0-9]{6}$/.test(code)) return null;
  const row = await db.tradeInRequest.findUnique({ where: { code }, include: viewInclude });
  return row ? toView(row, config) : null;
}

/** El cliente acepta o rechaza la oferta final. Se confirma con su WhatsApp. */
export async function decideTradeIn(db: PrismaClient, config: Config, rawCode: string, input: DecisionInput) {
  const code = codeOf(rawCode);
  await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; status: TradeInStatus; customerWhatsapp: string; finalOfferCop: number | null }[]>`
      SELECT "id", "status"::text AS "status", "customerWhatsapp", "finalOfferCop" FROM "TradeInRequest" WHERE "code" = ${code} FOR UPDATE`;
    const r = locked[0];
    // Mismo mensaje si no existe o si el WhatsApp no coincide: no revela solicitudes ajenas.
    if (!r || r.customerWhatsapp !== input.whatsapp) {
      throw new AppError("FORBIDDEN", "El código o el WhatsApp no coinciden con una solicitud de retoma.");
    }
    if (r.status !== "oferta_enviada") {
      throw conflict(`Esta solicitud está "${STATUS_LABEL[r.status]}": no hay una oferta pendiente por responder.`);
    }
    const status: TradeInStatus = input.accept ? "aceptada" : "rechazada";
    await tx.tradeInRequest.update({ where: { id: r.id }, data: { status } });
    await tx.tradeInStatusChange.create({
      data: {
        requestId: r.id,
        status,
        note: input.accept
          ? `El cliente aceptó la oferta de ${formatCop(r.finalOfferCop ?? 0)}.`
          : "El cliente no aceptó la oferta.",
      },
    });
  });
  return (await getTradeInView(db, config, code))!;
}

// ---------------------------------------------------------------------------
// Panel admin
// ---------------------------------------------------------------------------

/**
 * Estados a los que puede pasar la retoma. "oferta_enviada" se incluye aunque todavía no haya oferta:
 * se llega a él PONIENDO la oferta (finalOfferCop), y el panel usa esta lista para mostrar ese
 * formulario. Sin oferta no hay nada que aceptar, así que "aceptada" sí exige que exista.
 */
export function allowedNext(r: { status: TradeInStatus; orderId: string | null; finalOfferCop: number | null }): TradeInStatus[] {
  return TRANSITIONS[r.status].filter((s) => {
    if (s === "cancelada" && r.orderId) return false; // ya se descontó en un pedido
    if (s === "aceptada" && r.finalOfferCop == null) return false; // falta la oferta
    return true;
  });
}

function toAdmin(r: Row, config: Config): AdminTradeInRequest {
  const answers = TradeInAnswers.parse(r.answers);
  const pickup = r.pickupAddress ? ShippingAddress.safeParse(r.pickupAddress) : undefined;
  return {
    ...toView(r, config),
    id: r.id,
    phoneModelId: r.phoneModelId,
    customer: { name: r.customerName, whatsapp: r.customerWhatsapp, email: r.customerEmail ?? undefined },
    answers,
    adjustments: Array.isArray(r.adjustments) ? (r.adjustments as { label: string; amountCop: number }[]) : [],
    pickupAddress: pickup?.success ? pickup.data : undefined,
    imei: r.imei ?? undefined,
    notes: r.notes ?? undefined,
    targetVariantId: r.targetVariantId ?? undefined,
    orderCode: r.order?.code,
    allowedNextStatuses: allowedNext(r),
    verdict: r.verdict ?? undefined,
    percentOfNew: r.percentOfNew ?? undefined,
    imeiCheck: r.imeiCheckStatus
      ? {
          status: r.imeiCheckStatus,
          checkedAt: r.imeiCheckedAt?.toISOString(),
          checkedBy: r.imeiCheckedBy ?? undefined,
        }
      : undefined,
  };
}

export async function adminListTradeIns(db: Db, q: AdminListQuery) {
  const term = q.q?.trim();
  const digits = term?.replace(/\D/g, "") ?? "";
  const where: Prisma.TradeInRequestWhereInput = {
    ...(q.status ? { status: q.status } : {}),
    ...(term
      ? {
          OR: [
            { code: { contains: term.toUpperCase() } },
            { customerName: { contains: term, mode: "insensitive" } },
            ...(digits.length >= 4 ? [{ customerWhatsapp: { contains: digits.slice(-10) } }] : []),
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    db.tradeInRequest.count({ where }),
    db.tradeInRequest.findMany({
      where,
      include: { phoneModel: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  const items: AdminTradeInSummary[] = rows.map((r) => ({
    code: r.code,
    status: r.status,
    valuationMode: r.valuationMode,
    handover: r.handover,
    deviceName: r.phoneModel.name,
    storageGb: r.storageGb,
    customerName: r.customerName,
    customerWhatsapp: r.customerWhatsapp,
    estimateCop: r.estimateCop,
    finalOfferCop: r.finalOfferCop ?? undefined,
    preferredDate: r.preferredDate ?? undefined,
    createdAt: r.createdAt.toISOString(),
  }));
  return { items, page: q.page, pageSize: q.pageSize, total };
}

export async function adminGetTradeIn(db: Db, config: Config, rawCode: string): Promise<AdminTradeInRequest> {
  const row = await db.tradeInRequest.findUnique({ where: { code: codeOf(rawCode) }, include: viewInclude });
  if (!row) throw notFound("No existe una retoma con ese código.");
  return toAdmin(row, config);
}

/**
 * Cambia el estado y/o pone la oferta final. Poner `finalOfferCop` deja la solicitud en
 * "oferta_enviada" (el cliente la acepta en la web o por WhatsApp).
 */
export async function adminUpdateTradeIn(
  db: PrismaClient,
  config: Config,
  rawCode: string,
  input: AdminUpdateInput,
  userId: string,
): Promise<AdminTradeInRequest> {
  const code = codeOf(rawCode);
  if (input.status === undefined && input.finalOfferCop === undefined && input.imeiCheck === undefined) {
    throw badRequest("Indica un estado nuevo, la oferta final o el resultado de la revisión del IMEI.");
  }
  await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      { id: string; status: TradeInStatus; orderId: string | null; finalOfferCop: number | null; imei: string | null; imeiCheckStatus: string | null }[]
    >`
      SELECT "id", "status"::text AS "status", "orderId", "finalOfferCop", "imei", "imeiCheckStatus"::text AS "imeiCheckStatus"
      FROM "TradeInRequest" WHERE "code" = ${code} FOR UPDATE`;
    const r = locked[0];
    if (!r) throw notFound("No existe una retoma con ese código.");

    // Revisión del IMEI (manual en imeicolombia.com.co). "reportado" → no se recibe.
    let imeiStatus = r.imeiCheckStatus;
    if (input.imeiCheck) {
      if (!r.imei) throw badRequest("Esta solicitud no tiene IMEI. Pídeselo al cliente (*#06#) antes de revisarlo.");
      if (input.imeiCheck === "reportado" && r.orderId) {
        throw conflict("Esta retoma ya se descontó en un pedido. Cancela ese pedido antes de rechazarla.");
      }
      const staff = await tx.staffUser.findUnique({ where: { id: userId }, select: { name: true } });
      await tx.tradeInRequest.update({
        where: { id: r.id },
        data: { imeiCheckStatus: input.imeiCheck, imeiCheckedAt: new Date(), imeiCheckedBy: staff?.name ?? null },
      });
      imeiStatus = input.imeiCheck;
      if (input.imeiCheck === "reportado") {
        if (["rechazada", "completada", "cancelada"].includes(r.status)) return;
        await tx.tradeInRequest.update({ where: { id: r.id }, data: { status: "rechazada" } });
        await tx.tradeInStatusChange.create({
          data: { requestId: r.id, status: "rechazada", note: input.note || "El IMEI aparece reportado: no podemos recibir este equipo.", userId },
        });
        return;
      }
      if (input.status === undefined && input.finalOfferCop === undefined) {
        await tx.tradeInStatusChange.create({
          data: {
            requestId: r.id,
            status: r.status,
            note: input.note || (input.imeiCheck === "sin_reporte" ? "IMEI revisado: sin reporte." : "IMEI pendiente de revisión."),
            userId,
          },
        });
        return;
      }
    }

    let status: TradeInStatus;
    let finalOfferCop = r.finalOfferCop;
    if (input.finalOfferCop !== undefined) {
      // Oferta nueva o corregida: solo antes de que el cliente la acepte.
      if (!["recibida", "en_revision", "oferta_enviada"].includes(r.status)) {
        throw conflict(`No se puede cambiar la oferta de una retoma "${STATUS_LABEL[r.status]}".`);
      }
      finalOfferCop = input.finalOfferCop;
      status = input.status ?? "oferta_enviada";
      // "aceptada" directo: el cliente ya la aceptó por WhatsApp o en la tienda.
      if (status !== "oferta_enviada" && status !== "aceptada") {
        throw badRequest("Con una oferta nueva el estado queda en oferta_enviada (o aceptada si el cliente ya dijo que sí).");
      }
    } else {
      status = input.status!;
      if (status === "oferta_enviada" && r.finalOfferCop == null) {
        throw badRequest("Para enviar la oferta escribe el valor que le pagamos al cliente.", { field: "finalOfferCop" });
      }
      const allowed = allowedNext(r);
      if (!allowed.includes(status)) {
        throw conflict(`No se puede pasar de "${STATUS_LABEL[r.status]}" a "${STATUS_LABEL[status]}".`, {
          from: r.status,
          to: status,
          allowed,
        });
      }
    }
    // Recibir un equipo sin revisar el IMEI es un riesgo legal (equipos hurtados).
    if (status === "completada" && imeiStatus !== "sin_reporte") {
      throw conflict("Antes de completar la retoma revisa el IMEI en imeicolombia.com.co y márcalo como \"sin reporte\".");
    }
    await tx.tradeInRequest.update({ where: { id: r.id }, data: { status, finalOfferCop } });
    const defaultNote =
      input.finalOfferCop !== undefined
        ? `Oferta final: ${formatCop(input.finalOfferCop)}`
        : status === "en_revision"
          ? "Recibimos tu equipo / fotos y lo estamos revisando."
          : status === "completada"
            ? "Equipo recibido. Retoma completada."
            : undefined;
    await tx.tradeInStatusChange.create({
      data: { requestId: r.id, status, note: input.note || defaultNote, userId },
    });
  });
  return adminGetTradeIn(db, config, code);
}

export async function adminListPrices(db: Db): Promise<TradeInPriceRow[]> {
  const models = await db.phoneModel.findMany({
    include: { tradeInPrices: { orderBy: { storageGb: "asc" } } },
    orderBy: [{ brand: "asc" }, { releaseYear: { sort: "desc", nulls: "last" } }, { name: "asc" }],
  });
  return models.map((m) => ({
    phoneModelId: m.id,
    modelName: m.name,
    brand: m.brand,
    storages: m.tradeInPrices.map((p) => ({
      storageGb: p.storageGb,
      baseValueCop: p.baseValueCop,
      isActive: p.isActive,
      newPriceCop: p.newPriceCop ?? undefined,
    })),
  }));
}

/** Reemplaza la tabla de valores de un modelo: las capacidades que no lleguen quedan inactivas. */
export async function adminSetPrices(db: PrismaClient, phoneModelId: string, input: PriceUpdateInput): Promise<TradeInPriceRow> {
  const sizes = input.storages.map((s) => s.storageGb);
  if (new Set(sizes).size !== sizes.length) throw badRequest("Hay capacidades repetidas.");
  await db.$transaction(async (tx) => {
    const model = await tx.phoneModel.findUnique({ where: { id: phoneModelId }, select: { id: true } });
    if (!model) throw notFound("No existe ese modelo de celular.");
    for (const s of input.storages) {
      await tx.tradeInPrice.upsert({
        where: { phoneModelId_storageGb: { phoneModelId, storageGb: s.storageGb } },
        create: { phoneModelId, storageGb: s.storageGb, baseValueCop: s.baseValueCop, isActive: s.isActive ?? true, newPriceCop: s.newPriceCop ?? null },
        update: { baseValueCop: s.baseValueCop, isActive: s.isActive ?? true, newPriceCop: s.newPriceCop ?? null },
      });
    }
    await tx.tradeInPrice.updateMany({ where: { phoneModelId, storageGb: { notIn: sizes } }, data: { isActive: false } });
  });
  return (await adminListPrices(db)).find((r) => r.phoneModelId === phoneModelId)!;
}

