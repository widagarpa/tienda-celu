/** Pedidos en el panel: listar, ver y cambiar estado (el rastreo público muestra el historial). */
import { Prisma, type OrderStatus, type PaymentMethod, type PrismaClient } from "@prisma/client";
import type {
  AdminOrder,
  AdminOrderListResponse,
  AdminOrderListQuery as AdminOrderListQuerySchema,
  UpdateOrderStatusRequest as UpdateOrderStatusSchema,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { AppError, notFound } from "../../errors.ts";
import { orderInclude, statusLabel, toOrder, type OrderRow } from "../orders/mappers.ts";
import { applyStockDelta } from "./products.ts";
import { releaseCouponTx } from "../orders/coupons.ts";

type ListQuery = z.output<typeof AdminOrderListQuerySchema>;
type UpdateStatus = z.output<typeof UpdateOrderStatusSchema>;

/**
 * Flujo de estados:
 *   pendiente → pago_en_revision (transferencia) → pagado → enviado → entregado
 *   contraentrega: pendiente → enviado → entregado (se cobra al entregar)
 *   cancelado desde cualquier estado no final (devuelve el stock).
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pendiente: ["pago_en_revision", "pagado", "enviado", "cancelado"],
  pago_en_revision: ["pagado", "pendiente", "cancelado"],
  pagado: ["enviado", "cancelado"],
  enviado: ["entregado", "cancelado"],
  entregado: [],
  cancelado: [],
};

export function allowedNextStatuses(status: OrderStatus, method: PaymentMethod): OrderStatus[] {
  return TRANSITIONS[status].filter((next) => {
    if (next === "pago_en_revision") return method === "transferencia";
    // Solo contraentrega se despacha sin pago confirmado.
    if (status === "pendiente" && next === "enviado") return method === "contraentrega";
    return true;
  });
}

/** Nota por defecto visible en el rastreo. */
const DEFAULT_NOTE: Partial<Record<OrderStatus, string>> = {
  pago_en_revision: "Recibimos tu comprobante; lo estamos revisando.",
  pagado: "Pago confirmado. Estamos alistando tu pedido.",
  enviado: "Tu pedido va en camino.",
  entregado: "Pedido entregado. ¡Gracias por tu compra!",
  cancelado: "Pedido cancelado.",
  pendiente: "El pedido volvió a quedar pendiente de pago.",
};

const toAdminOrder = (o: OrderRow): AdminOrder => ({
  ...toOrder(o),
  allowedNextStatuses: allowedNextStatuses(o.status, o.paymentMethod),
  paymentProof: o.paymentProof
    ? {
        contentType: o.paymentProof.contentType as "image/jpeg" | "image/png" | "image/webp" | "application/pdf",
        sizeBytes: o.paymentProof.sizeBytes,
        uploadedAt: o.paymentProof.uploadedAt.toISOString(),
        note: o.paymentProof.note ?? undefined,
      }
    : undefined,
});

const codeOf = (raw: string) => raw.trim().toUpperCase();

/**
 * Al cancelar un pedido: devuelve el stock (con bitácora), el uso del cupón y, si tenía una retoma
 * aplicada, la deja libre para otro pedido. Se usa desde el panel y al vencer un pago en línea no completado.
 */
export async function releaseCancelledOrderTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  code: string,
  userId: string | null,
): Promise<void> {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  for (const item of items) {
    await applyStockDelta(tx, item.variantId, item.quantity, "cancelacion", code, userId, orderId);
  }
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { couponCode: true, createdAt: true } });
  await releaseCouponTx(tx, order.couponCode, order.createdAt);
  const tradeIn = await tx.tradeInRequest.findUnique({ where: { orderId }, select: { id: true } });
  if (tradeIn) {
    await tx.tradeInRequest.update({ where: { id: tradeIn.id }, data: { orderId: null } });
    await tx.tradeInStatusChange.create({
      data: { requestId: tradeIn.id, status: "aceptada", note: `El pedido ${code} se canceló: la retoma vuelve a estar disponible.`, userId },
    });
  }
}

export async function listOrders(db: PrismaClient, q: ListQuery): Promise<AdminOrderListResponse> {
  const term = q.q?.trim();
  const digits = term?.replace(/\D/g, "") ?? "";
  const filters: Prisma.OrderWhereInput[] = [];
  // Por despachar: pagados + contraentrega pendientes (se pagan al recibir). Manda sobre `status`.
  if (q.toShip) filters.push({ OR: [{ status: "pagado" }, { status: "pendiente", paymentMethod: "contraentrega" }] });
  else if (q.status) filters.push({ status: q.status });
  if (term) {
    filters.push({
      OR: [
        { code: { contains: term.toUpperCase() } },
        { customerName: { contains: term, mode: "insensitive" } },
        ...(digits.length >= 4 ? [{ customerWhatsapp: { contains: digits.slice(-10) } }] : []),
      ],
    });
  }
  const where: Prisma.OrderWhereInput = filters.length ? { AND: filters } : {};
  const [total, rows] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      include: { items: { select: { quantity: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return {
    items: rows.map((o) => ({
      id: o.id,
      code: o.code,
      status: o.status,
      paymentMethod: o.paymentMethod,
      customerName: o.customerName,
      customerWhatsapp: o.customerWhatsapp,
      city: o.city,
      itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
      totalCop: o.totalCop,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    })),
    page: q.page,
    pageSize: q.pageSize,
    total,
  };
}

export async function getOrder(db: PrismaClient, code: string): Promise<AdminOrder> {
  const row = await db.order.findUnique({ where: { code: codeOf(code) }, include: orderInclude });
  if (!row) throw notFound("No existe un pedido con ese código.");
  return toAdminOrder(row);
}

export async function updateOrderStatus(
  db: PrismaClient,
  rawCode: string,
  input: UpdateStatus,
  userId: string,
): Promise<AdminOrder> {
  const code = codeOf(rawCode);
  await db.$transaction(
    async (tx) => {
      // Bloquea el pedido para que dos personas no lo cambien a la vez.
      const locked = await tx.$queryRaw<{ id: string; status: OrderStatus; paymentMethod: PaymentMethod; fulfillmentMethod: string }[]>`
        SELECT "id", "status", "paymentMethod", "fulfillmentMethod"::text AS "fulfillmentMethod" FROM "Order" WHERE "code" = ${code} FOR UPDATE`;
      const order = locked[0];
      if (!order) throw notFound("No existe un pedido con ese código.");
      const allowed = allowedNextStatuses(order.status, order.paymentMethod);
      if (!allowed.includes(input.status)) {
        throw new AppError(
          "CONFLICT",
          `No se puede pasar de "${statusLabel[order.status]}" a "${statusLabel[input.status]}".`,
          { from: order.status, to: input.status, allowed },
        );
      }
      await tx.order.update({ where: { id: order.id }, data: { status: input.status } });
      await tx.orderStatusChange.create({
        data: { orderId: order.id, status: input.status, note: input.note || (order.fulfillmentMethod === "recoger_en_tienda" && input.status === "enviado" ? "Tu pedido está listo para recoger en la tienda." : DEFAULT_NOTE[input.status]), userId },
      });
      if (input.status === "cancelado") await releaseCancelledOrderTx(tx, order.id, code, userId);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
  return getOrder(db, code);
}
