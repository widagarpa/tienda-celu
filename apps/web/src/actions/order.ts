"use server";

import { PAYMENT_PROOF_MAX_BYTES, PaymentProofFields, PaymentProofMime, type PaymentProofReceipt } from "@tienda-celu/contracts";
import { uploadPaymentProof } from "@/lib/api";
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
