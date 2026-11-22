/**
 * Pagos en línea (0.5.0): Wompi (tarjeta, PSE, Nequi, Bancolombia) con su Web Checkout.
 *
 * Flujo:
 * 1. POST /v1/checkout con paymentMethod "wompi" → crea el pedido (reserva el stock) y devuelve
 *    `payment.redirectUrl`: el front lleva al cliente a pagar en Wompi.
 * 2. Wompi devuelve al cliente a `/pedido/<código>?id=<transacción>`. El front puede llamar
 *    POST /v1/payments/wompi/verify con ese id para refrescar el estado de inmediato.
 * 3. Wompi avisa al servidor con el evento `transaction.updated` (POST /v1/payments/wompi/events).
 *    Pago aprobado → el pedido pasa a "pagado". Rechazado → sigue "pendiente" y el cliente puede
 *    reintentar con POST /v1/orders/:code/payment (nuevo link de pago).
 * 4. Si no paga a tiempo (WOMPI_ORDER_TTL_MINUTES), el pedido se cancela solo y se libera el stock.
 */
import { z } from "zod";
import { ColombianMobile } from "./primitives.ts";
import { OrderCode, OrderTracking, PaymentInstructions } from "./orders.ts";

/**
 * Evento que envía Wompi. Se valida la firma con `signature.properties`, `timestamp` y el secreto
 * de eventos; por eso el esquema es flexible (Wompi puede agregar campos).
 */
export const WompiEvent = z
  .object({
    event: z.string(),
    data: z.record(z.string(), z.unknown()),
    environment: z.string().optional(),
    signature: z.object({ properties: z.array(z.string()), checksum: z.string() }),
    timestamp: z.number().int(),
    sent_at: z.string().optional(),
  })
  .loose();

export const WompiVerifyRequest = z.object({
  /** `id` que Wompi agrega a la URL de redirección. */
  transactionId: z.string().trim().min(3).max(80),
});

/** El cliente pide un nuevo link de pago (pago rechazado o cerró la ventana). */
export const RetryPaymentRequest = z.object({
  /** Mismo WhatsApp del pedido: confirma que es el dueño. */
  whatsapp: ColombianMobile,
});

export const paymentEndpoints = {
  /** URL de eventos para el dashboard de Wompi (una por ambiente). Responde 200 si la firma es válida. */
  wompiEvents: { method: "POST", path: "/v1/payments/wompi/events", body: WompiEvent, response: z.object({ ok: z.literal(true) }) },
  /** Consulta la transacción en Wompi y actualiza el pedido. Devuelve el rastreo público. */
  wompiVerify: { method: "POST", path: "/v1/payments/wompi/verify", body: WompiVerifyRequest, response: OrderTracking },
  /** Nuevo link de pago para un pedido Wompi pendiente. */
  retryPayment: {
    method: "POST",
    path: "/v1/orders/:code/payment",
    body: RetryPaymentRequest,
    response: z.object({ code: OrderCode, payment: PaymentInstructions }),
  },
} as const;

export type WompiEvent = z.output<typeof WompiEvent>;
export type WompiVerifyRequest = z.input<typeof WompiVerifyRequest>;
export type RetryPaymentRequest = z.input<typeof RetryPaymentRequest>;
