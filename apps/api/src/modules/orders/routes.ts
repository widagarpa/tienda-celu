import { ApiError, endpoints } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { notFound } from "../../errors.ts";
import { checkout, quoteCart, trackOrder } from "./service.ts";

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
    async (req, reply) => reply.status(201).send(await checkout(app.db, app.config, req.body)),
  );

  app.get(
    endpoints.trackOrder.path,
    {
      schema: {
        tags: ["pedidos"],
        summary: "Rastrear un pedido por su código (sin datos personales)",
        params: z.object({ code: z.string().min(1).max(20) }),
        response: { 200: endpoints.trackOrder.response, ...errors },
      },
    },
    async (req) => {
      const tracking = await trackOrder(app.db, req.params.code);
      if (!tracking) throw notFound("No encontramos un pedido con ese código. Revisa que esté bien escrito (ej. TC-7K3P9Q).");
      return tracking;
    },
  );
};
