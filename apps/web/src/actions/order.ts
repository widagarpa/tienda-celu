"use server";

import {
  PAYMENT_PROOF_MAX_BYTES,
  PaymentProofFields,
  PaymentProofMime,
  RetryPaymentRequest,
  TrackOrderDetailRequest,
  type OrderTracking,
  type PaymentProofReceipt,
} from "@tienda-celu/contracts";
import { retryWompiPayment, trackOrderDetail, uploadPaymentProof } from "@/lib/api";
import type { Result } from "@/lib/api/types";
import { normalizeOrderCode } from "@/lib/order-code";

/**
 * WEB-14: el cliente sube el comprobante de su transferencia desde /pedido/[código].
 * Se valida aquí (tipo, tamaño, WhatsApp) para dar el error en español sin gastar la subida.
 */
export async function uploadPaymentProofAction(rawCode: string, form: FormData): Promise<Result<PaymentProofReceipt>> {
  const code = normalizeOrderCode(rawCode);
  if (!code) return { ok: false, error: { code: "VALIDATION_ERROR", message: "Código de pedido inválido." } };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Elige la foto o el PDF del comprobante." } };
  }
  if (!PaymentProofMime.safeParse(file.type).success) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Sube una foto (JPG, PNG) o un PDF." } };
  }
  if (file.size > PAYMENT_PROOF_MAX_BYTES) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "El archivo pesa más de 5 MB. Toma una captura de pantalla del comprobante." } };
  }
  const fields = PaymentProofFields.safeParse({
    whatsapp: form.get("whatsapp"),
    note: String(form.get("note") ?? "").trim() || undefined,
  });
  if (!fields.success) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Escribe el WhatsApp con el que hiciste el pedido (10 dígitos)." } };
  }

  const out = new FormData();
  out.set("file", file, file.name || "comprobante");
  out.set("whatsapp", fields.data.whatsapp);
  if (fields.data.note) out.set("note", fields.data.note);
  return uploadPaymentProof(code, out);
}

/** API-11: el cliente vuelve a intentar el pago con Wompi. Devuelve el link para ir a pagar. */
export async function retryWompiPaymentAction(rawCode: string, whatsapp: string): Promise<Result<{ redirectUrl: string }>> {
  const code = normalizeOrderCode(rawCode);
  if (!code) return { ok: false, error: { code: "VALIDATION_ERROR", message: "Código de pedido inválido." } };
  const body = RetryPaymentRequest.safeParse({ whatsapp });
  if (!body.success) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Escribe el WhatsApp con el que hiciste el pedido (10 dígitos)." } };
  }
  try {
    const r = await retryWompiPayment(code, body.data.whatsapp);
    if (!r.ok) return r;
    if (r.data.payment.method !== "wompi") {
      return { ok: false, error: { code: "INTERNAL_ERROR", message: "Este pedido no se paga en línea. Escríbenos por WhatsApp." } };
    }
    return { ok: true, data: { redirectUrl: r.data.payment.redirectUrl } };
  } catch {
    return { ok: false, error: { code: "INTERNAL_ERROR", message: "Se cortó la conexión. Inténtalo de nuevo." } };
  }
}

/** (0.15.0) Productos, total, ciudad y notas del pedido: solo con el WhatsApp con que se hizo. */
export async function trackOrderDetailAction(rawCode: string, whatsapp: string): Promise<Result<OrderTracking>> {
  const code = normalizeOrderCode(rawCode);
  if (!code) return { ok: false, error: { code: "VALIDATION_ERROR", message: "Código de pedido inválido." } };
  const body = TrackOrderDetailRequest.safeParse({ whatsapp });
  if (!body.success) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Escribe el WhatsApp con el que hiciste el pedido (10 dígitos)." } };
  }
  try {
    return await trackOrderDetail(code, body.data.whatsapp);
  } catch {
    return { ok: false, error: { code: "INTERNAL_ERROR", message: "Se cortó la conexión. Inténtalo de nuevo." } };
  }
}
