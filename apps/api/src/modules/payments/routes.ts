import { ApiError, paymentEndpoints as e } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { handleWompiEvent, retryPayment, verifyWompiTransaction } from "./service.ts";

const errors = { 400: ApiError, 401: ApiError, 403: ApiError, 404: ApiError, 409: ApiError, 429: ApiError, 500: ApiError };

/** Pagos en línea con Wompi (API-11). */
export const paymentRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db, config } = app;
  const tags = ["pagos"];

  app.post(
    e.wompiEvents.path,
    {
      schema: {
        tags,
        summary: "URL de eventos de Wompi (configúrala en el dashboard de comercios)",
        description: "Valida la firma (signature.checksum) con el secreto de eventos. Firma inválida → 401.",
        body: e.wompiEvents.body,
        response: { 200: e.wompiEvents.response, ...errors },
      },
    },
    async (req) => {
      const result = await handleWompiEvent(db, config, req.body);
      if ("ignored" in result) req.log.info({ reason: result.ignored }, "Evento de Wompi ignorado");
      return { ok: true as const };
    },
  );

  app.post(
    e.wompiVerify.path,
    {
      schema: {
        tags,
        summary: "Verificar un pago al volver de Wompi (?id=<transacción>)",
        body: e.wompiVerify.body,
        response: { 200: e.wompiVerify.response, ...errors },
      },
      config: { rateLimit: { max: config.rateLimit.checkoutMax * 3, timeWindow: "1 minute" } },
    },
    async (req) => verifyWompiTransaction(db, config, req.body.transactionId),
  );

  app.post(
    e.retryPayment.path,
    {
      schema: {
        tags,
        summary: "Nuevo link de pago para un pedido Wompi pendiente",
        params: z.object({ code: z.string().min(1).max(20) }),
        body: e.retryPayment.body,
        response: { 200: e.retryPayment.response, ...errors },
      },
      config: { rateLimit: { max: config.rateLimit.checkoutMax, timeWindow: "1 minute" } },
    },
    async (req) => retryPayment(db, config, req.params.code, req.body.whatsapp),
  );
};
