/**
 * Wompi (Colombia) — lógica pura: firma de integridad, link del Web Checkout y verificación de
 * eventos. Referencia: https://docs.wompi.co/docs/colombia/widget-checkout-web/ y /eventos/.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export const WOMPI_CHECKOUT_URL = "https://checkout.wompi.co/p/";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/**
 * Firma de integridad: SHA256("<referencia><monto en centavos><moneda>[<vencimiento>]<secreto>").
 * Se calcula SIEMPRE en el servidor: el secreto nunca llega al navegador.
 */
export function integritySignature(input: {
  reference: string;
  amountInCents: number;
  currency?: "COP";
  expirationTime?: string;
  integritySecret: string;
}): string {
  return sha256(
    `${input.reference}${input.amountInCents}${input.currency ?? "COP"}${input.expirationTime ?? ""}${input.integritySecret}`,
  );
}

export type CheckoutLinkInput = {
  publicKey: string;
  integritySecret: string;
  reference: string;
  amountInCents: number;
  /** ISO 8601 UTC: después de esta hora Wompi no deja iniciar el pago. */
  expirationTime: string;
  redirectUrl: string;
  customer: { email?: string; fullName: string; phoneNumber: string };
  shipping?: { addressLine1: string; city: string; region: string; phoneNumber: string; name: string };
};

/** URL del Web Checkout (formulario GET de Wompi) con los datos del cliente prellenados. */
export function checkoutUrl(i: CheckoutLinkInput): string {
  const params = new URLSearchParams({
    "public-key": i.publicKey,
    currency: "COP",
    "amount-in-cents": String(i.amountInCents),
    reference: i.reference,
    "signature:integrity": integritySignature({
      reference: i.reference,
      amountInCents: i.amountInCents,
      expirationTime: i.expirationTime,
      integritySecret: i.integritySecret,
    }),
    "redirect-url": i.redirectUrl,
    "expiration-time": i.expirationTime,
    "customer-data:full-name": i.customer.fullName,
    "customer-data:phone-number": i.customer.phoneNumber,
    "customer-data:phone-number-prefix": "+57",
  });
  if (i.customer.email) params.set("customer-data:email", i.customer.email);
  if (i.shipping) {
    params.set("shipping-address:address-line-1", i.shipping.addressLine1);
    params.set("shipping-address:country", "CO");
    params.set("shipping-address:city", i.shipping.city);
    params.set("shipping-address:region", i.shipping.region);
    params.set("shipping-address:phone-number", i.shipping.phoneNumber);
    params.set("shipping-address:name", i.shipping.name);
  }
  return `${WOMPI_CHECKOUT_URL}?${params.toString()}`;
}

/** Lee "transaction.id" dentro de `data`. */
function pick(data: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[key] : undefined), data);
}

/**
 * Verifica la firma de un evento: SHA256(valores de signature.properties + timestamp + secreto),
 * comparada sin importar mayúsculas y en tiempo constante. Las propiedades se leen del evento
 * (Wompi puede cambiarlas), nunca de una lista fija.
 */
export function verifyEventChecksum(
  event: { data: unknown; signature: { properties: string[]; checksum: string }; timestamp: number },
  eventsSecret: string,
): boolean {
  const values = event.signature.properties.map((p) => {
    const v = pick(event.data, p);
    return v === undefined || v === null ? "" : String(v);
  });
  const expected = sha256(`${values.join("")}${event.timestamp}${eventsSecret}`);
  const given = event.signature.checksum.toLowerCase();
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export type WompiTransaction = {
  id: string;
  reference: string;
  status: "PENDING" | "APPROVED" | "DECLINED" | "VOIDED" | "ERROR";
  amountInCents: number;
  currency: string;
  paymentMethodType?: string;
};

/** Normaliza la transacción que llega en un evento o en la consulta a la API de Wompi. */
export function parseTransaction(raw: unknown): WompiTransaction | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const status = String(t.status ?? "");
  if (typeof t.id !== "string" || typeof t.reference !== "string" || typeof t.amount_in_cents !== "number") return null;
  if (!["PENDING", "APPROVED", "DECLINED", "VOIDED", "ERROR"].includes(status)) return null;
  return {
    id: t.id,
    reference: t.reference,
    status: status as WompiTransaction["status"],
    amountInCents: t.amount_in_cents,
    currency: String(t.currency ?? "COP"),
    paymentMethodType: typeof t.payment_method_type === "string" ? t.payment_method_type : undefined,
  };
}
