import type { PaymentMethod } from "@tienda-celu/contracts";

export const paymentLabel: Record<PaymentMethod, string> = {
  contraentrega: "Contraentrega (efectivo)",
  transferencia: "Transferencia Nequi / Bre-B",
  wompi: "Tarjeta o PSE",
  mercadopago: "Mercado Pago",
};

/**
 * Medios activos en el checkout. Las pasarelas (Wompi / Mercado Pago) se activan
 * cuando el negocio tenga la cuenta (BIZ-05) y el back las integre (API-11).
 */
export const enabledPaymentMethods: PaymentMethod[] = ["contraentrega", "transferencia"];
