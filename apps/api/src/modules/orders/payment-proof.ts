/** Comprobante de transferencia (0.6.0, WEB-14): el cliente lo sube y el panel lo revisa. */
import { randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { PAYMENT_PROOF_MAX_BYTES, type PaymentProofReceipt } from "@tienda-celu/contracts";
import type { Config } from "../../config.ts";
import { AppError, badRequest, conflict, notFound } from "../../errors.ts";
import { EXTENSION, deleteFile, detectFileType, loadFile, saveFile } from "../../lib/storage.ts";

/** Mismo mensaje si el pedido no existe o el WhatsApp no coincide: no revela pedidos ajenos. */
const NOT_YOURS = "No encontramos un pedido con ese código y ese WhatsApp.";

export async function uploadPaymentProof(
  db: PrismaClient,
  config: Config,
  rawCode: string,
  input: { whatsapp: string; note?: string; file: Buffer },
): Promise<PaymentProofReceipt> {
  if (input.file.length === 0) throw badRequest("Adjunta la foto o el PDF del comprobante.", { field: "file" });
  if (input.file.length > PAYMENT_PROOF_MAX_BYTES) {
    throw badRequest("El archivo pesa más de 5 MB. Envía una foto o captura más liviana.", { field: "file" });
  }
  const contentType = detectFileType(input.file);
  if (!contentType) {
    throw badRequest("Solo recibimos fotos (JPG, PNG, WEBP) o PDF del comprobante.", { field: "file" });
  }

  const code = rawCode.trim().toUpperCase();
  const order = await db.order.findUnique({ where: { code }, include: { paymentProof: true } });
  if (!order || order.customerWhatsapp !== input.whatsapp) throw notFound(NOT_YOURS);
  if (order.paymentMethod !== "transferencia") throw conflict("Este pedido no se paga por transferencia.");
  if (order.status !== "pendiente" && order.status !== "pago_en_revision") {
    throw conflict("Este pedido ya no está esperando un comprobante de pago.");
  }

  // Se guarda primero el archivo; si la base falla, se borra (no quedan archivos huérfanos).
  const key = `payment-proofs/${order.id}-${randomBytes(6).toString("hex")}.${EXTENSION[contentType]}`;
  await saveFile(config.uploadsDir, key, input.file);
  let previousKey: string | undefined;
  let status: "pendiente" | "pago_en_revision" = order.status;
  let receivedAt: Date;
  try {
    receivedAt = await db.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<{ status: string }[]>`
          SELECT "status"::text AS "status" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE`;
        const current = locked[0]?.status;
        if (current !== "pendiente" && current !== "pago_en_revision") {
          throw conflict("Este pedido ya no está esperando un comprobante de pago.");
        }
        const prev = await tx.paymentProof.findUnique({ where: { orderId: order.id } });
        previousKey = prev?.storageKey;
        const data = { storageKey: key, contentType, sizeBytes: input.file.length, note: input.note || null, uploadedAt: new Date() };
        const saved = await tx.paymentProof.upsert({ where: { orderId: order.id }, create: { orderId: order.id, ...data }, update: data });
        if (current === "pendiente") {
          await tx.order.update({ where: { id: order.id }, data: { status: "pago_en_revision" } });
          await tx.orderStatusChange.create({
            data: { orderId: order.id, status: "pago_en_revision", note: "Recibimos tu comprobante; lo estamos revisando." },
          });
        } else {
          await tx.orderStatusChange.create({
            data: { orderId: order.id, status: "pago_en_revision", note: "Recibimos un comprobante nuevo; lo estamos revisando." },
          });
        }
        status = "pago_en_revision";
        return saved.uploadedAt;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  } catch (e) {
    await deleteFile(config.uploadsDir, key);
    throw e;
  }
  if (previousKey && previousKey !== key) await deleteFile(config.uploadsDir, previousKey);
  return { code, status, receivedAt: receivedAt.toISOString() };
}

/** Panel: el archivo del comprobante (con sesión; nunca una URL pública). */
export async function readPaymentProof(db: PrismaClient, config: Config, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const order = await db.order.findUnique({ where: { code }, include: { paymentProof: true } });
  if (!order?.paymentProof) throw notFound("Este pedido no tiene comprobante de pago.");
  const data = await loadFile(config.uploadsDir, order.paymentProof.storageKey);
  if (!data) throw new AppError("NOT_FOUND", "El archivo del comprobante ya no está disponible. Pídeselo al cliente por WhatsApp.");
  return {
    data,
    contentType: order.paymentProof.contentType,
    filename: `comprobante-${code}.${EXTENSION[order.paymentProof.contentType] ?? "bin"}`,
  };
}
