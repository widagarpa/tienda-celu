import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import { PAYMENT_PROOF_MAX_BYTES } from "@tienda-celu/contracts";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { endpoints, type ApiError } from "@tienda-celu/contracts";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import {
  createJsonSchemaTransform,
  hasZodFastifySchemaValidationErrors,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { z } from "zod";

// Mensajes de validación de zod en español (los del contrato ya vienen en español).
z.config(z.locales.es());
import { loadConfig, type Config } from "./config.ts";
import { createDb } from "./db.ts";
import { AppError } from "./errors.ts";
import { clientIpOf } from "./lib/client-ip.ts";
import { cloudinaryStore, type ImageStore } from "./lib/cloudinary.ts";
import { adminRoutes } from "./modules/admin/routes.ts";
import { catalogRoutes } from "./modules/catalog/routes.ts";
import { orderRoutes } from "./modules/orders/routes.ts";
import { tradeInRoutes } from "./modules/tradein/routes.ts";
import { paymentRoutes } from "./modules/payments/routes.ts";
import { chatRoutes } from "./modules/chat/routes.ts";

declare module "fastify" {
  interface FastifyInstance {
    db: PrismaClient;
    config: Config;
    /** (0.11.0) Fotos de producto (Cloudinary). null = no configurado: el panel solo acepta links. */
    imageStore: ImageStore | null;
  }
}

export type BuildOptions = {
  db?: PrismaClient;
  config?: Config;
  logger?: boolean;
  /** Para tests: fotos falsas (sin red). Sin esto se usa Cloudinary si CLOUDINARY_URL está bien. */
  imageStore?: ImageStore | null;
};

/** Error de salida: la respuesta no cumple el contrato (bug del back, nunca culpa del cliente). */
class ResponseContractError extends Error {
  readonly issues: unknown;
  constructor(url: string, issues: unknown) {
    super(`La respuesta de ${url} no cumple el contrato`);
    this.issues = issues;
  }
}

const apiError = (code: ApiError["error"]["code"], message: string, details?: unknown): ApiError => ({
  error: details === undefined ? { code, message } : { code, message, details },
});

export async function buildApp(opts: BuildOptions = {}): Promise<FastifyInstance> {
  const config = opts.config ?? loadConfig();
  const db = opts.db ?? createDb();
  const ownsDb = !opts.db;

  const app = Fastify({
    logger:
      (opts.logger ?? !config.isTest)
        ? { level: config.isProduction ? "info" : "debug", redact: ["req.headers.authorization"] }
        : false,
    trustProxy: config.trustProxy.length ? config.trustProxy : false,
    bodyLimit: 100 * 1024,
  }).withTypeProvider<ZodTypeProvider>();

  app.decorate("db", db);
  // Registros con la IP real del cliente cuando la web la firma (contrato 0.8.0).
  app.addHook("onRequest", async (req) => {
    const ip = clientIpOf(req, config.clientIpSecret);
    if (ip !== req.ip) req.log = req.log.child({ clientIp: ip });
  });
  app.decorate("config", config);
  app.decorate("imageStore", opts.imageStore !== undefined ? opts.imageStore : config.cloudinary ? cloudinaryStore(config.cloudinary) : null);
  if (config.cloudinaryProblem) app.log.warn(`Fotos de producto apagadas: ${config.cloudinaryProblem}`);
  if (ownsDb) app.addHook("onClose", async () => db.$disconnect());

  // Entrada: zod del contrato. Salida: safeParse con el mismo esquema (valida y aplica defaults).
  // No se usa el serializador de la librería porque usa z.encode, que no soporta el preprocess
  // de ColombianMobile del contrato.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(({ schema, url }) => {
    const zod = schema as unknown as z.ZodType;
    if (typeof zod?.safeParse !== "function") return (data) => JSON.stringify(data);
    return (data) => {
      const result = zod.safeParse(data);
      if (!result.success) throw new ResponseContractError(url, result.error.issues);
      return JSON.stringify(result.data);
    };
  });

  // --- Seguridad (API-14) --------------------------------------------------
  await app.register(helmet, {
    // La API solo responde JSON; la CSP estricta la relaja únicamente la UI de /docs.
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: "same-site" },
  });
  await app.register(cors, {
    origin: config.corsOrigins,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "authorization"],
    maxAge: 600,
  });
  await app.register(rateLimit, {
    global: true,
    max: config.rateLimit.max,
    timeWindow: "1 minute",
    allowList: config.rateLimit.allowList,
    // IP real del cliente si la web la firmó (contrato 0.8.0); si no, la de la conexión.
    keyGenerator: (req) => clientIpOf(req, config.clientIpSecret),
    errorResponseBuilder: (_req, ctx) => {
      const err = new AppError("RATE_LIMITED", "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.", {
        retryAfterSeconds: Math.ceil(ctx.ttl / 1000),
      });
      return err;
    },
  });

  // Archivos (comprobantes de pago): un archivo por petición, máximo 5 MB, en memoria.
  await app.register(multipart, {
    limits: { fileSize: PAYMENT_PROOF_MAX_BYTES, files: 1, fields: 5, fieldSize: 1024, parts: 8 },
  });

  // --- OpenAPI en /docs (solo fuera de producción) ----------------------------
  await app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: "Tienda Celu API",
        version: "0.2.0",
        description:
          "API de la tienda en línea. Esquemas generados desde `@tienda-celu/contracts` (zod). Errores con la forma `{ error: { code, message, details? } }`.",
      },
      components: {
        securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "Token de /v1/admin/auth/login" } },
      },
      tags: [
        { name: "salud" },
        { name: "catálogo" },
        { name: "pedidos" },
        { name: "tienda" },
        { name: "retoma" },
        { name: "pagos" },
        { name: "admin" },
      ],
    },
    transform: createJsonSchemaTransform({ skipList: ["/docs", "/docs/*", "/docs/json", "/docs/yaml", "/docs/static/*"] }),
  });
  // En producción no se publica: el mapa de rutas del panel le ahorra trabajo a un atacante (seguridad B4).
  if (!config.isProduction) {
    await app.register(swaggerUi, {
      routePrefix: "/docs",
      staticCSP: true,
      transformStaticCSP: (header) => header,
    });
  }

  // --- Errores con la forma ApiError ---------------------------------------
  app.setErrorHandler((err: FastifyError | AppError | ResponseContractError, req, reply) => {
    if (err instanceof AppError) {
      if (err.code === "RATE_LIMITED") reply.header("retry-after", String((err.details as { retryAfterSeconds: number }).retryAfterSeconds));
      return reply.status(err.statusCode).send(apiError(err.code, err.message, err.details));
    }
    if (hasZodFastifySchemaValidationErrors(err)) {
      const fields = err.validation.map((v) => ({
        field: [err.validationContext, v.instancePath.replace(/^\//, "").replaceAll("/", ".")].filter(Boolean).join("."),
        message: v.message,
      }));
      return reply.status(400).send(apiError("VALIDATION_ERROR", "Revisa los datos enviados: hay campos inválidos.", { fields }));
    }
    if (err instanceof ResponseContractError) {
      req.log.error({ issues: err.issues }, err.message);
      return reply.status(500).send(apiError("INTERNAL_ERROR", "Tuvimos un problema. Inténtalo de nuevo en un momento."));
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return reply.status(409).send(apiError("CONFLICT", "Ya existe un registro con ese valor único.", { fields: err.meta?.target }));
    }
    const status = (err as FastifyError).statusCode ?? 500;
    if (status === 413) return reply.status(413).send(apiError("VALIDATION_ERROR", "La solicitud es demasiado grande."));
    if (status >= 400 && status < 500) {
      return reply.status(status).send(apiError("VALIDATION_ERROR", "Solicitud inválida.", { reason: err.message }));
    }
    req.log.error(err);
    return reply.status(500).send(apiError("INTERNAL_ERROR", "Tuvimos un problema. Inténtalo de nuevo en un momento."));
  });
  app.setNotFoundHandler((req, reply) =>
    reply.status(404).send(apiError("NOT_FOUND", `No existe la ruta ${req.method} ${req.url.split("?")[0]}.`)),
  );

  // --- Rutas ---------------------------------------------------------------
  app.get(
    "/health",
    { schema: { tags: ["salud"], summary: "Estado de la API", response: { 200: endpoints.health.response } }, config: { rateLimit: false } },
    async () => ({ ok: true as const }),
  );
  app.get(
    "/health/db",
    { schema: { tags: ["salud"], summary: "Estado de la base de datos" }, config: { rateLimit: false } },
    async (_req, reply) => {
      try {
        await db.$queryRaw`SELECT 1`;
        return { ok: true as const };
      } catch {
        return reply.status(503).send(apiError("INTERNAL_ERROR", "La base de datos no responde."));
      }
    },
  );
  await app.register(catalogRoutes);
  await app.register(orderRoutes);
  await app.register(adminRoutes);
  await app.register(tradeInRoutes);
  await app.register(paymentRoutes);
  // /v1/chat: lo mantiene el Chat IA (apps/api/src/modules/chat).
  await app.register(chatRoutes);

  return app;
}
