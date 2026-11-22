import { ApiError, endpoints, Slug } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { notFound } from "../../errors.ts";
import { getPhoneModelBySlug, getProductBySlug, listPhoneModels, listProducts } from "./service.ts";

const errors = { 400: ApiError, 404: ApiError, 429: ApiError, 500: ApiError };
const SlugParams = z.object({ slug: z.string().min(1).max(120) });

/** Catálogo público: API-03 (listar / filtrar / detalle / búsqueda) y API-04 (compatibilidad). */
export const catalogRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    endpoints.listProducts.path,
    {
      schema: {
        tags: ["catálogo"],
        summary: "Listar, filtrar y buscar productos",
        description:
          "`q` ignora tildes, exige todas las palabras y entiende sinónimos (funda→forro, mica→vidrio, play→ps, usado→reacondicionado…). `phoneModelId` (id o slug) devuelve el celular, sus accesorios y los universales (cargadores, audio y accesorios sin modelos listados).",
        querystring: endpoints.listProducts.query,
        response: { 200: endpoints.listProducts.response, ...errors },
      },
      // El front serializa los booleanos como texto: "inStockOnly=false" debe significar false
      // (z.coerce.boolean lo convertiría en true).
      preValidation: async (req) => {
        const query = req.query as Record<string, unknown>;
        if (query.inStockOnly === "false" || query.inStockOnly === "0" || query.inStockOnly === "") delete query.inStockOnly;
      },
    },
    async (req) => listProducts(app.db, req.query),
  );

  app.get(
    endpoints.getProduct.path,
    {
      schema: {
        tags: ["catálogo"],
        summary: "Detalle de un producto por slug",
        params: SlugParams,
        response: { 200: endpoints.getProduct.response, ...errors },
      },
    },
    async (req) => {
      const product = Slug.safeParse(req.params.slug).success ? await getProductBySlug(app.db, req.params.slug) : null;
      if (!product) throw notFound("No encontramos ese producto. Puede que ya no esté disponible.");
      return product;
    },
  );

  app.get(
    endpoints.listPhoneModels.path,
    {
      schema: {
        tags: ["catálogo"],
        summary: "Modelos de celular para el selector \"¿Cuál es tu celular?\"",
        response: { 200: endpoints.listPhoneModels.response, ...errors },
      },
    },
    async () => ({ items: await listPhoneModels(app.db) }),
  );

  app.get(
    endpoints.getPhoneModel.path,
    {
      schema: {
        tags: ["catálogo"],
        summary: "Detalle de un modelo de celular por slug",
        params: SlugParams,
        response: { 200: endpoints.getPhoneModel.response, ...errors },
      },
    },
    async (req) => {
      const model = await getPhoneModelBySlug(app.db, req.params.slug);
      if (!model) throw notFound("No encontramos ese modelo de celular.");
      return model;
    },
  );
};
