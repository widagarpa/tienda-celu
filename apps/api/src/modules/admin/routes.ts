import { ApiError, PRODUCT_IMAGE_MAX_BYTES, adminEndpoints as e } from "@tienda-celu/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { badRequest } from "../../errors.ts";
import { login, logout, requireStaff } from "./auth.ts";
import { PHOTO_TOO_LARGE, photosNotConfigured, uploadProductImage } from "./images.ts";
import { clientIpOf } from "../../lib/client-ip.ts";
import { getOrder, listOrders, updateOrderStatus } from "./orders.ts";
import { readPaymentProof } from "../orders/payment-proof.ts";
import { listSearchMisses } from "../catalog/search-misses.ts";
import { changeOwnPassword, createStaff, listStaff, updateStaff } from "./staff.ts";
import { createCoupon, listCoupons, updateCoupon } from "./coupons.ts";
import { createSubcategory, deleteSubcategory, listAdminSubcategories, reorderSubcategories, updateSubcategory } from "./subcategories.ts";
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
        summary: "Iniciar sesión (5 fallos en 15 min bloquean esa cuenta desde esa IP)",
        body: e.login.body,
        response: { 200: e.login.response, ...errors },
      },
      config: { rateLimit: { max: app.config.rateLimit.loginMax, timeWindow: "1 minute" } },
    },
    async (req) => login(db, app.config, req.body, clientIpOf(req, app.config.clientIpSecret)),
  );
  app.post(
    e.logout.path,
    { schema: { tags, security, summary: "Cerrar sesión", response: { 200: e.logout.response, ...errors } }, preValidation: anyStaff },
    async (req) => {
      await logout(db, req.staff!.sessionId);
      return { ok: true as const };
    },
  );
  app.get(
    e.me.path,
    { schema: { tags, security, summary: "Usuario de la sesión", response: { 200: e.me.response, ...errors } }, preValidation: anyStaff },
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
      preValidation: anyStaff,
    },
    async (req) => listAdminProducts(db, req.query),
  );
  app.get(
    e.getProduct.path,
    { schema: { tags, security, summary: "Detalle admin de un producto", params: IdParams, response: { 200: e.getProduct.response, ...errors } }, preValidation: anyStaff },
    async (req) => getAdminProduct(db, req.params.id),
  );
  app.post(
    e.createProduct.path,
    {
      schema: { tags, security, summary: "Crear producto con variantes (solo admin)", body: e.createProduct.body, response: { 201: e.createProduct.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createProduct(db, req.body, userId(req))),
  );
  app.patch(
    e.updateProduct.path,
    {
      schema: { tags, security, summary: "Editar producto, fotos y compatibilidad (solo admin)", params: IdParams, body: e.updateProduct.body, response: { 200: e.updateProduct.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req) => updateProduct(db, req.params.id, req.body),
  );
  app.delete(
    e.deleteProduct.path,
    { schema: { tags, security, summary: "Desactivar producto (solo admin)", params: IdParams, response: { 200: e.deleteProduct.response, ...errors } }, preValidation: adminOnly },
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
      preValidation: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createVariant(db, req.params.id, req.body, userId(req))),
  );
  app.patch(
    e.updateVariant.path,
    {
      schema: { tags, security, summary: "Editar variante: precio, condición, IMEI… (solo admin)", params: IdParams, body: e.updateVariant.body, response: { 200: e.updateVariant.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req) => updateVariant(db, req.params.id, req.body, userId(req)),
  );
  app.delete(
    e.deleteVariant.path,
    { schema: { tags, security, summary: "Desactivar variante (solo admin)", params: IdParams, response: { 200: e.deleteVariant.response, ...errors } }, preValidation: adminOnly },
    async (req) => deactivateVariant(db, req.params.id),
  );
  app.post(
    e.adjustStock.path,
    {
      schema: { tags, security, summary: "Ajustar stock (ingreso o conteo)", params: IdParams, body: e.adjustStock.body, response: { 200: e.adjustStock.response, ...errors } },
      preValidation: anyStaff,
    },
    async (req) => adjustStock(db, req.params.id, req.body, userId(req)),
  );
  app.get(
    e.listMovements.path,
    { schema: { tags, security, summary: "Bitácora de inventario de una variante", params: IdParams, response: { 200: e.listMovements.response, ...errors } }, preValidation: anyStaff },
    async (req) => ({ items: await listMovements(db, req.params.id) }),
  );
  app.get(
    e.inventory.path,
    {
      schema: { tags, security, summary: "Inventario con alerta de stock bajo", querystring: e.inventory.query, response: { 200: e.inventory.response, ...errors } },
      preValidation: anyStaff,
    },
    async (req) => inventory(db, req.query),
  );

  // --- Pedidos ---------------------------------------------------------------
  app.get(
    e.listOrders.path,
    {
      schema: { tags, security, summary: "Listar pedidos", querystring: e.listOrders.query, response: { 200: e.listOrders.response, ...errors } },
      preValidation: anyStaff,
    },
    async (req) => listOrders(db, req.query),
  );
  app.get(
    e.getOrder.path,
    { schema: { tags, security, summary: "Detalle de un pedido", params: CodeParams, response: { 200: e.getOrder.response, ...errors } }, preValidation: anyStaff },
    async (req) => getOrder(db, req.params.code),
  );
  // (0.6.0) Archivo del comprobante: solo con sesión del panel; se muestra en línea, nunca en caché.
  app.get(
    e.getPaymentProof.path,
    {
      schema: { tags, security, summary: "Descargar el comprobante de pago de un pedido (archivo)", params: CodeParams },
      preValidation: anyStaff,
    },
    async (req, reply) => {
      const proof = await readPaymentProof(db, app.config, req.params.code);
      return reply
        .type(proof.contentType)
        .header("content-disposition", `inline; filename="${proof.filename}"`)
        .header("x-content-type-options", "nosniff")
        .send(proof.data);
    },
  );
  app.patch(
    e.updateOrderStatus.path,
    {
      schema: { tags, security, summary: "Cambiar el estado de un pedido", params: CodeParams, body: e.updateOrderStatus.body, response: { 200: e.updateOrderStatus.response, ...errors } },
      preValidation: anyStaff,
    },
    async (req) => updateOrderStatus(db, req.params.code, req.body, userId(req)),
  );

  // --- Modelos de celular ------------------------------------------------------
  app.post(
    e.createPhoneModel.path,
    {
      schema: { tags, security, summary: "Crear modelo de celular (solo admin)", body: e.createPhoneModel.body, response: { 201: e.createPhoneModel.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createPhoneModel(db, req.body)),
  );
  app.patch(
    e.updatePhoneModel.path,
    {
      schema: { tags, security, summary: "Editar modelo de celular (solo admin)", params: IdParams, body: e.updatePhoneModel.body, response: { 200: e.updatePhoneModel.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req) => updatePhoneModel(db, req.params.id, req.body),
  );

  // --- Fotos de producto (0.11.0, API-08) --------------------------------------------
  app.get(
    e.uploadStatus.path,
    {
      schema: {
        tags,
        security,
        summary: "¿Se pueden subir fotos? (Cloudinary configurado; ?check=true prueba las llaves)",
        description:
          "Sin `check`, solo dice si hay CLOUDINARY_URL válida (o `reason` si está mal escrita). Con `check=true`, además prueba las llaves contra Cloudinary sin subir nada (`verified`).",
        querystring: e.uploadStatus.query,
        response: { 200: e.uploadStatus.response, ...errors },
      },
      preValidation: anyStaff,
    },
    async (req) => {
      const store = app.imageStore;
      if (!store) {
        const problem = app.config.cloudinaryProblem;
        return problem ? { productImages: false, reason: problem } : { productImages: false };
      }
      if (!req.query.check) return { productImages: true };
      const result = await store.check();
      return result.ok ? { productImages: true, verified: true } : { productImages: true, verified: false, reason: result.reason };
    },
  );
  app.post(
    e.uploadProductImage.path,
    {
      schema: {
        tags,
        security,
        summary: "Subir una foto de producto (multipart: file) y recibir su link (solo admin)",
        description:
          "JPG, PNG o WEBP de máximo 10 MB. Responde 201 con `url` para guardar en `images` del producto o la variante. 409 si falta configurar Cloudinary.",
        response: { 201: e.uploadProductImage.response, ...errors },
      },
      preValidation: adminOnly,
    },
    async (req, reply) => {
      const store = app.imageStore;
      if (!store) throw photosNotConfigured(app.config.cloudinaryProblem);
      if (!req.isMultipart()) throw badRequest("Envía la foto como formulario con archivo (multipart/form-data).");
      let file: Buffer | undefined;
      try {
        // Las fotos pueden pesar más que un comprobante (5 MB, el límite general).
        for await (const part of req.parts({ limits: { fileSize: PRODUCT_IMAGE_MAX_BYTES } })) {
          if (part.type !== "file") continue;
          if (part.fieldname !== "file" || file) {
            await part.toBuffer();
            continue;
          }
          file = await part.toBuffer();
        }
      } catch (err) {
        const code = (err as { code?: string }).code ?? "";
        if (code === "FST_REQ_FILE_TOO_LARGE") throw badRequest(PHOTO_TOO_LARGE, { field: "file" });
        if (code.startsWith("FST_")) throw badRequest("No pudimos leer el formulario. Vuelve a intentarlo.");
        throw err;
      }
      const image = await uploadProductImage(store, file, (err) => req.log.error({ err }, "Cloudinary: no se pudo subir la foto"));
      return reply.status(201).send(image);
    },
  );

  // --- Lo que buscan y no tenemos (0.10.0) -----------------------------------------
  app.get(
    e.listSearchMisses.path,
    {
      schema: {
        tags,
        security,
        summary: "Búsquedas sin resultados: lo que la gente pide y la tienda no tiene",
        querystring: e.listSearchMisses.query,
        response: { 200: e.listSearchMisses.response, ...errors },
      },
      preValidation: anyStaff,
    },
    async (req) => listSearchMisses(db, req.query),
  );

  // --- Empleados (0.4.0) ---------------------------------------------------------
  app.get(
    e.listStaff.path,
    { schema: { tags, security, summary: "Listar empleados (solo admin)", response: { 200: e.listStaff.response, ...errors } }, preValidation: adminOnly },
    async () => ({ items: await listStaff(db) }),
  );
  app.post(
    e.createStaff.path,
    {
      schema: { tags, security, summary: "Crear empleado (solo admin)", body: e.createStaff.body, response: { 201: e.createStaff.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createStaff(db, req.body)),
  );
  app.patch(
    e.updateStaff.path,
    {
      schema: {
        tags,
        security,
        summary: "Editar, desactivar, desbloquear o restablecer la clave de un empleado (solo admin)",
        params: IdParams,
        body: e.updateStaff.body,
        response: { 200: e.updateStaff.response, ...errors },
      },
      preValidation: adminOnly,
    },
    async (req) => updateStaff(db, req.params.id, req.body),
  );
  app.post(
    e.changePassword.path,
    {
      schema: { tags, security, summary: "Cambiar mi clave", body: e.changePassword.body, response: { 200: e.changePassword.response, ...errors } },
      preValidation: anyStaff,
      config: { rateLimit: { max: app.config.rateLimit.loginMax, timeWindow: "1 minute" } },
    },
    async (req) => {
      await changeOwnPassword(db, app.config, req.staff!.id, req.staff!.sessionId, req.body);
      return { ok: true as const };
    },
  );

  // --- Cupones (0.16.0, API-12) ----------------------------------------------------
  app.get(
    e.listCoupons.path,
    { schema: { tags, security, summary: "Listar cupones (solo admin)", response: { 200: e.listCoupons.response, ...errors } }, preValidation: adminOnly },
    async () => ({ items: await listCoupons(db) }),
  );
  app.post(
    e.createCoupon.path,
    {
      schema: { tags, security, summary: "Crear cupón (solo admin)", body: e.createCoupon.body, response: { 201: e.createCoupon.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createCoupon(db, req.body)),
  );
  app.patch(
    e.updateCoupon.path,
    {
      schema: {
        tags,
        security,
        summary: "Editar o desactivar un cupón (solo admin)",
        params: IdParams,
        body: e.updateCoupon.body,
        response: { 200: e.updateCoupon.response, ...errors },
      },
      preValidation: adminOnly,
    },
    async (req) => updateCoupon(db, req.params.id, req.body),
  );

  // --- Subcategorías (0.17.0) ------------------------------------------------------
  app.get(
    e.listSubcategories.path,
    {
      schema: { tags, security, summary: "Listar subcategorías, también inactivas, con su número de productos (solo admin)", response: { 200: e.listSubcategories.response, ...errors } },
      preValidation: adminOnly,
    },
    async () => ({ items: await listAdminSubcategories(db) }),
  );
  app.post(
    e.createSubcategory.path,
    {
      schema: { tags, security, summary: "Crear subcategoría; la clave sale del nombre (solo admin)", body: e.createSubcategory.body, response: { 201: e.createSubcategory.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req, reply) => reply.status(201).send(await createSubcategory(db, req.body)),
  );
  app.put(
    e.reorderSubcategories.path,
    {
      schema: { tags, security, summary: "Reordenar las subcategorías de una categoría (solo admin)", body: e.reorderSubcategories.body, response: { 200: e.reorderSubcategories.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req) => ({ items: await reorderSubcategories(db, req.body) }),
  );
  app.patch(
    e.updateSubcategory.path,
    {
      schema: {
        tags,
        security,
        summary: "Renombrar, mover o desactivar una subcategoría; la clave no cambia (solo admin)",
        params: IdParams,
        body: e.updateSubcategory.body,
        response: { 200: e.updateSubcategory.response, ...errors },
      },
      preValidation: adminOnly,
    },
    async (req) => updateSubcategory(db, req.params.id, req.body),
  );
  app.delete(
    e.deleteSubcategory.path,
    {
      schema: { tags, security, summary: "Borrar una subcategoría sin productos (solo admin)", params: IdParams, response: { 200: e.deleteSubcategory.response, ...errors } },
      preValidation: adminOnly,
    },
    async (req) => {
      await deleteSubcategory(db, req.params.id);
      return { ok: true as const };
    },
  );
};
