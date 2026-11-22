import { ApiError, adminEndpoints as e } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { login, logout, requireStaff } from "./auth.ts";
import { getOrder, listOrders, updateOrderStatus } from "./orders.ts";
import {
  adjustStock,
  createPhoneModel,
  createProduct,
  createVariant,
  deactivateProduct,
  deactivateVariant,
  getAdminProduct,
  inventory,
  listAdminProducts,
  listMovements,
  updatePhoneModel,
  updateProduct,
  updateVariant,
} from "./products.ts";

const errors = { 400: ApiError, 401: ApiError, 403: ApiError, 404: ApiError, 409: ApiError, 429: ApiError, 500: ApiError };
const IdParams = z.object({ id: z.string().min(1).max(64) });
const CodeParams = z.object({ code: z.string().min(1).max(20) });

/** Panel de administración: API-07 (auth), API-08 (CRUD), API-09 (inventario) y pedidos. */
export const adminRoutes: FastifyPluginAsyncZod = async (app) => {
  const db = app.db;
  const anyStaff = requireStaff(db);
  const adminOnly = requireStaff(db, "admin");
  const tags = ["admin"];
  const security = [{ bearer: [] }];
  const userId = (req: { staff?: { id: string } }) => req.staff!.id;
  // Datos internos: que ningún navegador ni proxy los guarde.
  app.addHook("onSend", async (_req, reply) => {
    reply.header("cache-control", "no-store");
  });

  // --- Auth --------------------------------------------------------------
  app.post(
    e.login.path,
    {
      schema: {
        tags,
        summary: "Iniciar sesión (bloqueo tras 5 intentos fallidos en 15 min)",
        body: e.login.body,
        response: { 200: e.login.response, ...errors },
      },
      config: { rateLimit: { max: app.config.rateLimit.loginMax, timeWindow: "1 minute" } },
    },
    async (req) => login(db, app.config, req.body, req.ip),
  );
  app.post(
    e.logout.path,
    { schema: { tags, security, summary: "Cerrar sesión", response: { 200: e.logout.response, ...errors } }, preHandler: anyStaff },
    async (req) => {
      await logout(db, req.staff!.sessionId);
      return { ok: true as const };
    },
  );
  app.get(
    e.me.path,
    { schema: { tags, security, summary: "Usuario de la sesión", response: { 200: e.me.response, ...errors } }, preHandler: anyStaff },
    async (req) => {
      const { sessionId: _sessionId, ...user } = req.staff!;
      return user;
    },
  );

  // --- Productos -----------------------------------------------------------
  app.get(
    e.listProducts.path,
    {
      schema: { tags, security, summary: "Listar productos (incluye inactivos)", querystring: e.listProducts.query, response: { 200: e.listProducts.response, ...errors } },
      preHandler: anyStaff,
    },
    async (req) => listAdminProducts(db, req.query),
  );
  app.get(
    e.getProduct.path,
    { schema: { tags, security, summary: "Detalle admin de un producto", params: IdParams, response: { 200: e.getProduct.response, ...errors } }, preHandler: anyStaff },
    async (req) => getAdminProduct(db, req.params.id),
  );
  app.post(
    e.createProduct.path,
    {
      schema: { tags, security, summary: "Crear producto con variantes (solo admin)", body: e.createProduct.body, response: { 201: e.createProduct.response, ...errors } },
      preHandler: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createProduct(db, req.body, userId(req))),
  );
  app.patch(
    e.updateProduct.path,
    {
      schema: { tags, security, summary: "Editar producto, fotos y compatibilidad (solo admin)", params: IdParams, body: e.updateProduct.body, response: { 200: e.updateProduct.response, ...errors } },
      preHandler: adminOnly,
    },
    async (req) => updateProduct(db, req.params.id, req.body),
  );
  app.delete(
    e.deleteProduct.path,
    { schema: { tags, security, summary: "Desactivar producto (solo admin)", params: IdParams, response: { 200: e.deleteProduct.response, ...errors } }, preHandler: adminOnly },
    async (req) => {
      await deactivateProduct(db, req.params.id);
      return { ok: true as const };
    },
  );

  // --- Variantes e inventario ------------------------------------------------
  app.post(
    e.createVariant.path,
    {
      schema: { tags, security, summary: "Agregar variante (solo admin)", params: IdParams, body: e.createVariant.body, response: { 201: e.createVariant.response, ...errors } },
      preHandler: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createVariant(db, req.params.id, req.body, userId(req))),
  );
  app.patch(
    e.updateVariant.path,
    {
      schema: { tags, security, summary: "Editar variante: precio, condición, IMEI… (solo admin)", params: IdParams, body: e.updateVariant.body, response: { 200: e.updateVariant.response, ...errors } },
      preHandler: adminOnly,
    },
    async (req) => updateVariant(db, req.params.id, req.body, userId(req)),
  );
  app.delete(
    e.deleteVariant.path,
    { schema: { tags, security, summary: "Desactivar variante (solo admin)", params: IdParams, response: { 200: e.deleteVariant.response, ...errors } }, preHandler: adminOnly },
    async (req) => deactivateVariant(db, req.params.id),
  );
  app.post(
    e.adjustStock.path,
    {
      schema: { tags, security, summary: "Ajustar stock (ingreso o conteo)", params: IdParams, body: e.adjustStock.body, response: { 200: e.adjustStock.response, ...errors } },
      preHandler: anyStaff,
    },
    async (req) => adjustStock(db, req.params.id, req.body, userId(req)),
  );
  app.get(
    e.listMovements.path,
    { schema: { tags, security, summary: "Bitácora de inventario de una variante", params: IdParams, response: { 200: e.listMovements.response, ...errors } }, preHandler: anyStaff },
    async (req) => ({ items: await listMovements(db, req.params.id) }),
  );
  app.get(
    e.inventory.path,
    {
      schema: { tags, security, summary: "Inventario con alerta de stock bajo", querystring: e.inventory.query, response: { 200: e.inventory.response, ...errors } },
      preHandler: anyStaff,
    },
    async (req) => inventory(db, req.query),
  );

  // --- Pedidos ---------------------------------------------------------------
  app.get(
    e.listOrders.path,
    {
      schema: { tags, security, summary: "Listar pedidos", querystring: e.listOrders.query, response: { 200: e.listOrders.response, ...errors } },
      preHandler: anyStaff,
    },
    async (req) => listOrders(db, req.query),
  );
  app.get(
    e.getOrder.path,
    { schema: { tags, security, summary: "Detalle de un pedido", params: CodeParams, response: { 200: e.getOrder.response, ...errors } }, preHandler: anyStaff },
    async (req) => getOrder(db, req.params.code),
  );
  app.patch(
    e.updateOrderStatus.path,
    {
      schema: { tags, security, summary: "Cambiar el estado de un pedido", params: CodeParams, body: e.updateOrderStatus.body, response: { 200: e.updateOrderStatus.response, ...errors } },
      preHandler: anyStaff,
    },
    async (req) => updateOrderStatus(db, req.params.code, req.body, userId(req)),
  );

  // --- Modelos de celular ------------------------------------------------------
  app.post(
    e.createPhoneModel.path,
    {
      schema: { tags, security, summary: "Crear modelo de celular (solo admin)", body: e.createPhoneModel.body, response: { 201: e.createPhoneModel.response, ...errors } },
      preHandler: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createPhoneModel(db, req.body)),
  );
  app.patch(
    e.updatePhoneModel.path,
    {
      schema: { tags, security, summary: "Editar modelo de celular (solo admin)", params: IdParams, body: e.updatePhoneModel.body, response: { 200: e.updatePhoneModel.response, ...errors } },
      preHandler: adminOnly,
    },
    async (req) => updatePhoneModel(db, req.params.id, req.body),
  );
};
