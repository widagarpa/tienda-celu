import { ApiError, endpoints } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { notFound } from "../../errors.ts";
import { checkout, quoteCart, trackOrder } from "./service.ts";
import { uploadPaymentProof } from "./payment-proof.ts";
import { PaymentProofFields } from "@tienda-celu/contracts";
import { badRequest } from "../../errors.ts";
import { clientIpOf } from "../../lib/client-ip.ts";

const errors = { 400: ApiError, 404: ApiError, 409: ApiError, 429: ApiError, 500: ApiError };

/** Carrito, checkout (API-05) y rastreo (API-06). */
export const orderRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    endpoints.quoteCart.path,
    {
      schema: {
        tags: ["pedidos"],
        summary: "Cotizar el carrito con precios y stock actuales",
        body: endpoints.quoteCart.body,
        response: { 200: endpoints.quoteCart.response, ...errors },
      },
    },
    async (req) => quoteCart(app.db, app.config, req.body),
  );

  app.post(
    endpoints.checkout.path,
    {
      schema: {
        tags: ["pedidos"],
        summary: "Crear un pedido (descuenta stock de forma atómica)",
        description:
          "Sin stock → 409 `OUT_OF_STOCK` con `details: { variantId, available }`. Wompi y Mercado Pago aún no están activos → 400.",
        body: endpoints.checkout.body,
        response: { 201: endpoints.checkout.response, ...errors },
      },
      config: { rateLimit: { max: app.config.rateLimit.checkoutMax, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      // El tope por IP no aplica a la lista blanca del rate limit (el propio equipo en desarrollo).
      const ip = clientIpOf(req, app.config.clientIpSecret);
      const limitedIp = app.config.rateLimit.allowList.includes(ip) ? undefined : ip;
      return reply.status(201).send(await checkout(app.db, app.config, req.body, limitedIp));
    },
  );

  const notFoundMessage = "No encontramos un pedido con ese código. Revisa que esté bien escrito (ej. TC-7K3P9Q).";
  const CodeParams = z.object({ code: z.string().min(1).max(20) });

  app.get(
    endpoints.trackOrder.path,
    {
      schema: {
        tags: ["pedidos"],
        summary: "Rastrear un pedido por su código (solo estado y fechas)",
        params: CodeParams,
        response: { 200: endpoints.trackOrder.response, ...errors },
      },
      config: { rateLimit: { max: app.config.rateLimit.trackMax, timeWindow: "1 minute" } },
    },
    async (req) => {
      const tracking = await trackOrder(app.db, req.params.code);
      if (!tracking) {
        req.log.warn({ code: req.params.code }, "rastreo de un pedido que no existe");
        throw notFound(notFoundMessage);
      }
      return tracking;
    },
  );

  app.post(
    endpoints.trackOrderDetail.path,
    {
      schema: {
        tags: ["pedidos"],
        summary: "Detalle del pedido (productos, total, ciudad y notas) con el WhatsApp del pedido",
        description: "Código inexistente o WhatsApp distinto → el mismo 404 (no revela pedidos ajenos).",
        params: CodeParams,
        body: endpoints.trackOrderDetail.body,
        response: { 200: endpoints.trackOrderDetail.response, ...errors },
      },
      config: { rateLimit: { max: app.config.rateLimit.trackMax, timeWindow: "1 minute" } },
    },
    async (req) => {
      const tracking = await trackOrder(app.db, req.params.code, req.body.whatsapp);
      if (!tracking) {
        req.log.warn({ code: req.params.code }, "detalle de pedido con código o WhatsApp que no coinciden");
        throw notFound(notFoundMessage);
      }
      return tracking;
    },
  );

  // (0.6.0) Comprobante de transferencia: multipart con file + whatsapp + note.
  app.post(
    endpoints.uploadPaymentProof.path,
    {
      schema: {
        tags: ["pedidos"],
        summary: "Subir el comprobante de una transferencia (multipart: file, whatsapp, note)",
        description: "JPG, PNG, WEBP o PDF de máximo 5 MB. El pedido pasa a 'pago_en_revision'.",
        params: z.object({ code: z.string().min(1).max(20) }),
        response: { 201: endpoints.uploadPaymentProof.response, ...errors },
      },
      config: { rateLimit: { max: app.config.rateLimit.checkoutMax, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      if (!req.isMultipart()) throw badRequest("Envía el comprobante como formulario con archivo (multipart/form-data).");
      const fields: Record<string, string> = {};
      let file: Buffer | undefined;
      try {
        for await (const part of req.parts()) {
          if (part.type === "file") {
            if (part.fieldname !== "file" || file) {
              await part.toBuffer();
              continue;
            }
            file = await part.toBuffer();
          } else if (typeof part.value === "string") {
            fields[part.fieldname] = part.value;
          }
        }
      } catch (e) {
        const code = (e as { code?: string }).code ?? "";
        if (code === "FST_REQ_FILE_TOO_LARGE") throw badRequest("El archivo pesa más de 5 MB. Envía una foto o captura más liviana.", { field: "file" });
        if (code.startsWith("FST_")) throw badRequest("No pudimos leer el formulario. Vuelve a intentarlo.");
        throw e;
      }
      const parsed = PaymentProofFields.safeParse(fields);
      if (!parsed.success) {
        throw badRequest("Revisa los datos enviados: hay campos inválidos.", {
          fields: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
        });
      }
      if (!file) throw badRequest("Adjunta la foto o el PDF del comprobante.", { field: "file" });
      const receipt = await uploadPaymentProof(app.db, app.config, req.params.code, { ...parsed.data, file });
      return reply.status(201).send(receipt);
    },
  );
};
