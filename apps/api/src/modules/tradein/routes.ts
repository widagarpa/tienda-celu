import { ApiError, tradeInEndpoints as e } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { notFound } from "../../errors.ts";
import { requireStaff } from "../admin/auth.ts";
import {
  adminGetTradeIn,
  adminListPrices,
  adminListTradeIns,
  adminSetPrices,
  adminUpdateTradeIn,
  createTradeInRequest,
  decideTradeIn,
  getSettings,
  getTradeInView,
  listTradeInModels,
  quoteTradeIn,
  setSettings,
  storeInfo,
} from "./service.ts";

const errors = { 400: ApiError, 401: ApiError, 403: ApiError, 404: ApiError, 409: ApiError, 429: ApiError, 500: ApiError };
const CodeParams = z.object({ code: z.string().min(1).max(20) });

/** Tienda (GET /v1/store) y retoma: públicas (API-16) y panel. */
export const tradeInRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db, config } = app;
  const tags = ["retoma"];

  app.get(
    e.store.path,
    { schema: { tags: ["tienda"], summary: "Datos de la tienda: dirección, horario, recoger y retoma", response: { 200: e.store.response, ...errors } } },
    async () => storeInfo(config),
  );

  app.get(
    e.listModels.path,
    { schema: { tags, summary: "Modelos que recibimos en retoma y su valor máximo", response: { 200: e.listModels.response, ...errors } } },
    async () => ({ items: await listTradeInModels(db) }),
  );

  app.post(
    e.quote.path,
    {
      schema: {
        tags,
        summary: "Calculadora: valor estimado del equipo y diferencia a pagar",
        body: e.quote.body,
        response: { 200: e.quote.response, ...errors },
      },
    },
    async (req) => quoteTradeIn(db, req.body),
  );

  app.post(
    e.createRequest.path,
    {
      schema: {
        tags,
        summary: "Formulario de retoma (valoración en línea o en la tienda)",
        body: e.createRequest.body,
        response: { 201: e.createRequest.response, ...errors },
      },
      config: { rateLimit: { max: config.rateLimit.checkoutMax, timeWindow: "1 minute" } },
    },
    async (req, reply) => reply.status(201).send(await createTradeInRequest(db, config, req.body)),
  );

  app.get(
    e.getRequest.path,
    {
      schema: { tags, summary: "Estado de una solicitud de retoma (sin datos personales)", params: CodeParams, response: { 200: e.getRequest.response, ...errors } },
      config: { rateLimit: { max: config.rateLimit.trackMax, timeWindow: "1 minute" } },
    },
    async (req) => {
      const view = await getTradeInView(db, config, req.params.code);
      if (!view) {
        req.log.warn({ code: req.params.code }, "consulta de una retoma que no existe");
        throw notFound("No encontramos una retoma con ese código. Revisa que esté bien escrito (ej. RT-7K3P9Q).");
      }
      return view;
    },
  );

  app.post(
    e.decide.path,
    {
      schema: {
        tags,
        summary: "El cliente acepta o rechaza la oferta final",
        params: CodeParams,
        body: e.decide.body,
        response: { 200: e.decide.response, ...errors },
      },
      config: { rateLimit: { max: config.rateLimit.loginMax, timeWindow: "1 minute" } },
    },
    async (req) => decideTradeIn(db, config, req.params.code, req.body),
  );

  // --- Panel ----------------------------------------------------------------
  await app.register(async (scope) => {
    // Un plugin anidado no hereda el type provider: sin esto req.body/params/query quedan como unknown.
    const admin = scope.withTypeProvider<ZodTypeProvider>();
    const anyStaff = requireStaff(db);
    const adminOnly = requireStaff(db, "admin");
    const security = [{ bearer: [] }];
    const atags = ["admin"];
    admin.addHook("onSend", async (_req, reply) => {
      reply.header("cache-control", "no-store");
    });

    admin.get(
      e.adminList.path,
      { schema: { tags: atags, security, summary: "Listar retomas", querystring: e.adminList.query, response: { 200: e.adminList.response, ...errors } }, preValidation: anyStaff },
      async (req) => adminListTradeIns(db, req.query),
    );
    admin.get(
      e.adminGet.path,
      { schema: { tags: atags, security, summary: "Detalle de una retoma", params: CodeParams, response: { 200: e.adminGet.response, ...errors } }, preValidation: anyStaff },
      async (req) => adminGetTradeIn(db, config, req.params.code),
    );
    admin.patch(
      e.adminUpdate.path,
      {
        schema: { tags: atags, security, summary: "Cambiar estado o poner la oferta final", params: CodeParams, body: e.adminUpdate.body, response: { 200: e.adminUpdate.response, ...errors } },
        preValidation: anyStaff,
      },
      async (req) => adminUpdateTradeIn(db, config, req.params.code, req.body, req.staff!.id),
    );
    admin.get(
      e.adminPrices.path,
      { schema: { tags: atags, security, summary: "Tabla de valores de retoma", response: { 200: e.adminPrices.response, ...errors } }, preValidation: anyStaff },
      async () => ({ items: await adminListPrices(db) }),
    );
    admin.put(
      e.adminSetPrices.path,
      {
        schema: {
          tags: atags,
          security,
          summary: "Valores de retoma de un modelo (solo admin)",
          params: z.object({ phoneModelId: z.string().min(1).max(64) }),
          body: e.adminSetPrices.body,
          response: { 200: e.adminSetPrices.response, ...errors },
        },
        preValidation: adminOnly,
      },
      async (req) => adminSetPrices(db, req.params.phoneModelId, req.body),
    );
    admin.get(
      e.adminSettings.path,
      { schema: { tags: atags, security, summary: "Reglas de la calculadora", response: { 200: e.adminSettings.response, ...errors } }, preValidation: anyStaff },
      async () => getSettings(db),
    );
    admin.put(
      e.adminSetSettings.path,
      {
        schema: { tags: atags, security, summary: "Editar reglas de la calculadora (solo admin)", body: e.adminSetSettings.body, response: { 200: e.adminSetSettings.response, ...errors } },
        preValidation: adminOnly,
      },
      async (req) => setSettings(db, req.body),
    );
  });
};
