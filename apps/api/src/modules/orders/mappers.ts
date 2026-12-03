import type { Prisma } from "@prisma/client";
import type { Order, OrderStatus, OrderTracking, PaymentMethod, PaymentSummary, Utm } from "@tienda-celu/contracts";

/** Último intento de pago en línea (definido aquí para no importar el módulo de pagos). */
function paymentSummary(a: { status: PaymentSummary["status"]; paymentMethodType: string | null; expiresAt: Date } | undefined): PaymentSummary | undefined {
  return a ? { provider: "wompi", status: a.status, methodType: a.paymentMethodType ?? undefined, expiresAt: a.expiresAt.toISOString() } : undefined;
}

export const orderInclude = {
  items: { orderBy: { id: "asc" } },
  statusHistory: { orderBy: [{ at: "asc" }, { id: "asc" }] },
  tradeIn: { select: { code: true } },
  payments: { orderBy: { createdAt: "desc" }, take: 1 },
  paymentProof: { select: { contentType: true, sizeBytes: true, uploadedAt: true, note: true } },
} satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export const paymentLabel: Record<PaymentMethod, string> = {
  contraentrega: "Contraentrega (efectivo)",
  transferencia: "Transferencia Nequi / Bre-B",
  wompi: "Tarjeta o PSE",
  mercadopago: "Mercado Pago",
};

export const statusLabel: Record<OrderStatus, string> = {
  pendiente: "Pendiente",
  pago_en_revision: "Pago en revisión",
  pagado: "Pagado",
  enviado: "Enviado",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

function utm(json: Prisma.JsonValue | null): Utm | undefined {
  if (!json || typeof json !== "object" || Array.isArray(json)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(json)) if (typeof v === "string") out[k] = v;
  return out;
}

const history = (o: OrderRow) =>
  o.statusHistory.map((h) => ({ status: h.status, at: h.at.toISOString(), note: h.note ?? undefined }));

export function toOrder(o: OrderRow): Order {
  return {
    id: o.id,
    code: o.code,
    status: o.status,
    items: o.items.map((i) => ({
      variantId: i.variantId,
      productName: i.productName,
      variantLabel: i.variantLabel,
      unitPriceCop: i.unitPriceCop,
      quantity: i.quantity,
    })),
    subtotalCop: o.subtotalCop,
    shippingCop: o.shippingCop,
    discountCop: o.discountCop,
    totalCop: o.totalCop,
    paymentMethod: o.paymentMethod,
    customer: { name: o.customerName, whatsapp: o.customerWhatsapp, email: o.customerEmail ?? undefined },
    shipping: {
      department: o.department,
      city: o.city,
      address: o.address,
      neighborhood: o.neighborhood ?? undefined,
      notes: o.shippingNotes ?? undefined,
    },
    utm: utm(o.utm),
    statusHistory: history(o),
    createdAt: o.createdAt.toISOString(),
    fulfillmentMethod: o.fulfillmentMethod,
    tradeInCode: o.tradeIn?.code,
    payment: paymentSummary(o.payments[0]),
    couponCode: o.couponCode ?? undefined,
  };
}

/** Vista pública del rastreo: sin nombre, teléfono ni dirección (solo la ciudad). */
/** Rastreo con solo el código: sin productos, total, ciudad ni notas (revisión de seguridad B2). */
export function toPublicTracking(o: OrderRow): OrderTracking {
  const { items: _items, totalCop: _total, city: _city, statusHistory, ...rest } = toTracking(o);
  return { ...rest, statusHistory: statusHistory.map(({ status, at }) => ({ status, at })), detailHidden: true };
}

export function toTracking(o: OrderRow): OrderTracking {
  return {
    code: o.code,
    status: o.status,
    statusHistory: history(o),
    items: o.items.map(({ productName, variantLabel, quantity }) => ({ productName, variantLabel, quantity })),
    totalCop: o.totalCop,
    city: o.city,
    createdAt: o.createdAt.toISOString(),
    fulfillmentMethod: o.fulfillmentMethod,
    payment: paymentSummary(o.payments[0]),
    paymentMethod: o.paymentMethod,
    hasPaymentProof: o.paymentProof !== null,
  };
}
