import type { PaymentMethod } from "@tienda-celu/contracts";

export const paymentLabel: Record<PaymentMethod, string> = {
  contraentrega: "Contraentrega (efectivo)",
  transferencia: "Transferencia Nequi / Bre-B",
  wompi: "Tarjeta, PSE o Nequi",
  mercadopago: "Mercado Pago",
};

/** Orden en que se muestran los medios de pago en el checkout. */
const paymentOrder: PaymentMethod[] = ["wompi", "transferencia", "contraentrega", "mercadopago"];

/**
 * Medios activos en el checkout: los que dice la API en GET /v1/store (`paymentMethods`, 0.5.0; "wompi"
 * aparece solo cuando hay llaves). Una API anterior no lo manda: quedan contraentrega y transferencia.
 */
export function activePaymentMethods(fromStore: PaymentMethod[] | undefined): PaymentMethod[] {
  const on = new Set(fromStore ?? ["contraentrega", "transferencia"]);
  return paymentOrder.filter((m) => on.has(m));
}
