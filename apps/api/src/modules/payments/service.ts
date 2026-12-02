/**
 * Pagos en línea con Wompi (API-11, 0.5.0): link de pago por pedido, eventos, verificación al
 * volver del checkout, reintento y vencimiento de pedidos no pagados.
 */
import { Prisma, type PrismaClient } from "@prisma/client";
import type { OrderTracking, PaymentInstructions, PaymentMethod, WompiEvent } from "@tienda-celu/contracts";
import type { Config } from "../../config.ts";
import { AppError, badRequest, conflict, notFound } from "../../errors.ts";
import { formatCop } from "../../lib/format.ts";
import { releaseCancelledOrderTx } from "../admin/orders.ts";
import { orderInclude, toTracking } from "../orders/mappers.ts";
import { checkoutUrl, parseTransaction, verifyEventChecksum, type WompiTransaction } from "./wompi.ts";

type Tx = Prisma.TransactionClient;

/** Margen después del vencimiento por si Wompi confirma un pago que empezó a tiempo. */
const GRACE_MINUTES = 15;

export const wompiEnabled = (config: Config) =>
  Boolean(config.wompi.publicKey && config.wompi.integritySecret && config.wompi.eventsSecret);

/** Medios de pago activos: Wompi aparece solo cuando sus llaves están configuradas. */
export function enabledPaymentMethods(config: Config): PaymentMethod[] {
  return ["contraentrega", "transferencia", ...(wompiEnabled(config) ? (["wompi"] as const) : [])];
}

export const orderPaymentDeadline = (config: Config, createdAt: Date) =>
  new Date(createdAt.getTime() + config.wompi.orderTtlMinutes * 60_000);

type OrderForPayment = {
  id: string;
  code: string;
  totalCop: number;
  createdAt: Date;
  customerName: string;
  customerWhatsapp: string;
  customerEmail: string | null;
  fulfillmentMethod: "domicilio" | "recoger_en_tienda";
  address: string;
  city: string;
  department: string;
};

/**
 * Crea un intento de pago (referencia nueva "<código>-<n>": Wompi no deja reutilizarlas) y
 * devuelve el link del Web Checkout. El plazo es el del pedido, no se alarga con reintentos.
 */
export async function createPaymentAttemptTx(tx: Tx, config: Config, order: OrderForPayment): Promise<PaymentInstructions> {
  if (order.totalCop <= 0) {
    throw badRequest("Este pedido no tiene saldo por pagar en línea. Elige contraentrega o transferencia.");
  }
  const attempts = await tx.paymentAttempt.count({ where: { orderId: order.id } });
  const reference = `${order.code}-${attempts + 1}`;
  const expiresAt = orderPaymentDeadline(config, order.createdAt);
  const amountCents = order.totalCop * 100;
  await tx.paymentAttempt.create({ data: { orderId: order.id, reference, amountCents, expiresAt } });
  return {
    method: "wompi",
    redirectUrl: checkoutUrl({
      publicKey: config.wompi.publicKey,
      integritySecret: config.wompi.integritySecret,
      reference,
      amountInCents: amountCents,
      expirationTime: expiresAt.toISOString(),
      redirectUrl: `${config.publicWebUrl}/pedido/${order.code}`,
      customer: {
        fullName: order.customerName,
        phoneNumber: order.customerWhatsapp,
        email: order.customerEmail ?? undefined,
      },
      shipping:
        order.fulfillmentMethod === "domicilio"
          ? {
              addressLine1: order.address,
              city: order.city,
              region: order.department,
              phoneNumber: order.customerWhatsapp,
              name: order.customerName,
            }
          : undefined,
    }),
  };
}

// ---------------------------------------------------------------------------
// Aplicar una transacción (evento o verificación)
// ---------------------------------------------------------------------------

type ApplyResult = { orderCode: string; changed: boolean } | { ignored: string };

const METHOD_LABEL: Record<string, string> = {
  CARD: "tarjeta",
  PSE: "PSE",
  NEQUI: "Nequi",
  BANCOLOMBIA_TRANSFER: "Bancolombia",
  BANCOLOMBIA_QR: "QR Bancolombia",
  DAVIPLATA: "Daviplata",
};

/**
 * Actualiza el intento y el pedido según la transacción de Wompi. Idempotente: Wompi reintenta
 * eventos y el cliente puede verificar varias veces. Bloquea el pedido (FOR UPDATE) para que un
 * evento y una verificación simultáneos no lo dupliquen.
 */
export async function applyWompiTransaction(db: PrismaClient, t: WompiTransaction, raw: unknown): Promise<ApplyResult> {
  return db.$transaction(
    async (tx) => {
      const attempt = await tx.paymentAttempt.findUnique({ where: { reference: t.reference } });
      if (!attempt) return { ignored: `referencia desconocida ${t.reference}` };
      const locked = await tx.$queryRaw<{ id: string; code: string; status: string }[]>`
        SELECT "id", "code", "status"::text AS "status" FROM "Order" WHERE "id" = ${attempt.orderId} FOR UPDATE`;
      const order = locked[0]!;
      const fresh = await tx.paymentAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
      if (fresh.status === t.status && fresh.providerTxId === t.id) return { orderCode: order.code, changed: false };

      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: {
          status: t.status,
          providerTxId: t.id,
          paymentMethodType: t.paymentMethodType ?? fresh.paymentMethodType,
          raw: (raw ?? Prisma.DbNull) as Prisma.InputJsonValue,
        },
      });
      const method = t.paymentMethodType ? ` con ${METHOD_LABEL[t.paymentMethodType] ?? t.paymentMethodType}` : "";
      const history = (status: "pendiente" | "pagado" | "cancelado", note: string) =>
        tx.orderStatusChange.create({ data: { orderId: order.id, status, note } });

      if (t.status === "APPROVED") {
        if (t.amountInCents !== fresh.amountCents || t.currency !== "COP") {
          await history(order.status as "pendiente", `Wompi aprobó ${formatCop(t.amountInCents / 100)}, distinto al total del pedido: la tienda lo revisa (transacción ${t.id}).`);
          return { orderCode: order.code, changed: true };
        }
        if (order.status === "pendiente") {
          await tx.order.update({ where: { id: order.id }, data: { status: "pagado" } });
          await history("pagado", `Pago aprobado${method} (Wompi, transacción ${t.id}).`);
        } else if (order.status === "cancelado") {
          await history("cancelado", `Wompi aprobó un pago${method} después de cancelar el pedido: la tienda lo revisa para reembolsar (transacción ${t.id}).`);
        }
        return { orderCode: order.code, changed: true };
      }
      if (t.status !== "PENDING" && order.status === "pendiente" && fresh.status !== t.status) {
        await history("pendiente", `El pago${method} no se completó (${t.status === "DECLINED" ? "rechazado" : t.status === "VOIDED" ? "anulado" : "error"}). Puedes intentarlo de nuevo.`);
      }
      return { orderCode: order.code, changed: true };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

/** POST /v1/payments/wompi/events — firma inválida → 401 (Wompi reintenta; un tercero no pasa). */
export async function handleWompiEvent(db: PrismaClient, config: Config, event: WompiEvent): Promise<ApplyResult> {
  if (!wompiEnabled(config) || !verifyEventChecksum(event, config.wompi.eventsSecret)) {
    throw new AppError("UNAUTHORIZED", "Firma del evento inválida.");
  }
  if (event.event !== "transaction.updated") return { ignored: `evento ${event.event}` };
  // Un evento de pruebas nunca debe tocar pedidos de producción, ni al revés.
  const expectedEnv = config.wompi.sandbox ? "test" : "prod";
  if (event.environment && event.environment !== expectedEnv) return { ignored: `ambiente ${event.environment}` };
  const fromEvent = parseTransaction((event.data as { transaction?: unknown }).transaction);
  if (!fromEvent) return { ignored: "transacción sin datos" };
  // Wompi no firma la referencia del evento (revisión de seguridad I3): se aplica lo que responde su API.
  let found: { raw: unknown } | null;
  try {
    found = await fetchWompiTransaction(config, fromEvent.id);
  } catch {
    // 500 → Wompi reintenta el evento más tarde.
    throw new AppError("INTERNAL_ERROR", "No pudimos consultar la transacción en Wompi.");
  }
  const t = found && parseTransaction(found.raw);
  if (!t || t.id !== fromEvent.id) return { ignored: "la transacción no existe en Wompi" };
  return applyWompiTransaction(db, t, found!.raw);
}

// ---------------------------------------------------------------------------
// Verificación al volver del checkout
// ---------------------------------------------------------------------------

let fetchImpl: typeof fetch = (...args) => fetch(...args);
/** Solo tests: reemplaza la consulta HTTP a Wompi. */
export function setWompiFetch(f: typeof fetch): void {
  fetchImpl = f;
}

/** Consulta una transacción en la API de Wompi: null si no existe; lanza si Wompi no responde. */
async function fetchWompiTransaction(config: Config, transactionId: string): Promise<{ raw: unknown } | null> {
  const res = await fetchImpl(`${config.wompi.apiBase}/transactions/${encodeURIComponent(transactionId)}`, {
    headers: { authorization: `Bearer ${config.wompi.privateKey || config.wompi.publicKey}` },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Wompi respondió ${res.status}`);
  return { raw: ((await res.json()) as { data?: unknown })?.data };
}

async function trackingByCode(db: PrismaClient, config: Config, code: string): Promise<OrderTracking> {
  const row = await db.order.findUniqueOrThrow({ where: { code }, include: orderInclude });
  return toTracking(row);
}

/**
 * POST /v1/payments/wompi/verify — el cliente vuelve de Wompi con ?id=<transacción>; se consulta
 * la transacción en el servidor (el front ya no puede hacerlo) y se aplica igual que un evento.
 * Si Wompi no responde, se devuelve el estado actual: el evento llegará después.
 */
export async function verifyWompiTransaction(db: PrismaClient, config: Config, transactionId: string): Promise<OrderTracking> {
  if (!wompiEnabled(config)) throw badRequest("El pago en línea no está activo.");
  const known = await db.paymentAttempt.findUnique({ where: { providerTxId: transactionId }, include: { order: { select: { code: true } } } });
  let raw: unknown;
  try {
    const found = await fetchWompiTransaction(config, transactionId);
    if (!found) throw notFound("No encontramos ese pago en Wompi.");
    raw = found.raw;
  } catch (e) {
    if (e instanceof AppError) throw e;
    if (known) return trackingByCode(db, config, known.order.code);
    throw new AppError("INTERNAL_ERROR", "No pudimos consultar el pago en este momento. Revisa el estado de tu pedido en unos minutos.");
  }
  const t = parseTransaction(raw);
  if (!t) throw notFound("No encontramos ese pago en Wompi.");
  const result = await applyWompiTransaction(db, t, raw);
  if ("ignored" in result) throw notFound("Ese pago no corresponde a un pedido de la tienda.");
  return trackingByCode(db, config, result.orderCode);
}

// ---------------------------------------------------------------------------
// Reintentar el pago
// ---------------------------------------------------------------------------

export async function retryPayment(db: PrismaClient, config: Config, rawCode: string, whatsapp: string) {
  if (!wompiEnabled(config)) throw badRequest("El pago en línea no está activo.");
  const code = rawCode.trim().toUpperCase();
  const payment = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Order" WHERE "code" = ${code} FOR UPDATE`;
    const order = locked[0] ? await tx.order.findUnique({ where: { id: locked[0].id } }) : null;
    // Mismo mensaje si no existe o si el WhatsApp no coincide: no revela pedidos ajenos.
    if (!order || order.customerWhatsapp !== whatsapp) {
      throw new AppError("FORBIDDEN", "El código o el WhatsApp no coinciden con un pedido.");
    }
    if (order.paymentMethod !== "wompi") throw conflict("Este pedido no se paga en línea.");
    if (order.status !== "pendiente") throw conflict("Este pedido ya no tiene un pago pendiente.");
    if (await tx.paymentAttempt.findFirst({ where: { orderId: order.id, status: { in: ["APPROVED", "PENDING"] }, providerTxId: { not: null } } })) {
      throw conflict("Ya hay un pago aprobado o en proceso para este pedido. Espera unos minutos y revisa su estado.");
    }
    if (orderPaymentDeadline(config, order.createdAt) <= new Date()) {
      throw conflict("Se venció el tiempo para pagar este pedido. Haz el pedido de nuevo.");
    }
    return createPaymentAttemptTx(tx, config, order);
  });
  return { code, payment };
}

// ---------------------------------------------------------------------------
// Vencimiento: pedidos sin pagar liberan su stock
// ---------------------------------------------------------------------------

const hoursAgo = (now: Date, hours: number) => new Date(now.getTime() - hours * 3_600_000);

const EXPIRED_NOTE: Record<"wompi" | "transferencia" | "contraentrega", string> = {
  wompi: "No recibimos el pago a tiempo: el pedido se canceló y los productos quedaron libres.",
  transferencia: "No recibimos el comprobante a tiempo: el pedido se canceló y los productos quedaron libres.",
  contraentrega: "No pudimos confirmar el pedido a tiempo: se canceló y los productos quedaron libres. Escríbenos por WhatsApp si aún lo quieres.",
};

/**
 * Cancela los pedidos que siguen "pendiente" después de su plazo, devuelve el stock y libera la
 * retoma (así nadie aparta el inventario con pedidos que no piensa pagar). Corre cada pocos minutos.
 * - Wompi: plazo de pago (+15 min de margen) y sin pago aprobado.
 * - Transferencia: `orderHold.transferenciaHours` sin comprobante subido.
 * - Contraentrega: `orderHold.contraentregaHours` sin que la tienda lo despache.
 * Un plazo en 0 apaga el vencimiento de ese medio.
 */
export async function expireUnpaidOrders(db: PrismaClient, config: Config, now = new Date()): Promise<string[]> {
  const { transferenciaHours, contraentregaHours } = config.orderHold;
  const or: Prisma.OrderWhereInput[] = [
    {
      paymentMethod: "wompi",
      createdAt: { lt: new Date(now.getTime() - (config.wompi.orderTtlMinutes + GRACE_MINUTES) * 60_000) },
      payments: { none: { status: "APPROVED" } },
    },
  ];
  if (transferenciaHours) {
    or.push({ paymentMethod: "transferencia", createdAt: { lt: hoursAgo(now, transferenciaHours) }, paymentProof: null });
  }
  if (contraentregaHours) or.push({ paymentMethod: "contraentrega", createdAt: { lt: hoursAgo(now, contraentregaHours) } });
  const candidates = await db.order.findMany({
    where: { status: "pendiente", OR: or },
    select: { id: true, code: true, paymentMethod: true },
  });
  const expired: string[] = [];
  for (const c of candidates) {
    const done = await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ status: string }[]>`
        SELECT "status"::text AS "status" FROM "Order" WHERE "id" = ${c.id} FOR UPDATE`;
      if (locked[0]?.status !== "pendiente") return false;
      if (await tx.paymentAttempt.findFirst({ where: { orderId: c.id, status: "APPROVED" } })) return false;
      if (c.paymentMethod === "transferencia" && (await tx.paymentProof.findUnique({ where: { orderId: c.id } }))) return false;
      await tx.order.update({ where: { id: c.id }, data: { status: "cancelado" } });
      await tx.orderStatusChange.create({
        data: { orderId: c.id, status: "cancelado", note: EXPIRED_NOTE[c.paymentMethod as keyof typeof EXPIRED_NOTE] ?? EXPIRED_NOTE.wompi },
      });
      await tx.paymentAttempt.updateMany({ where: { orderId: c.id, status: "PENDING" }, data: { status: "VOIDED" } });
      await releaseCancelledOrderTx(tx, c.id, c.code, null);
      return true;
    });
    if (done) expired.push(c.code);
  }
  return expired;
}
