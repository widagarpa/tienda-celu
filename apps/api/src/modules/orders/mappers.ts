import type { Prisma } from "@prisma/client";
import type { Order, OrderStatus, OrderTracking, PaymentMethod, Utm } from "@tienda-celu/contracts";

export const orderInclude = {
  items: { orderBy: { id: "asc" } },
  statusHistory: { orderBy: [{ at: "asc" }, { id: "asc" }] },
  tradeIn: { select: { code: true } },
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
  };
}

/** Vista pública del rastreo: sin nombre, teléfono ni dirección (solo la ciudad). */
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
  };
}
