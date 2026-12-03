/** (0.17.0) Subcategorías desde el panel: API pública, admin y validación de productos. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { AdminProduct, AdminSubcategory, AdminSubcategoryListResponse, SUBCATEGORIES, SubcategoryListResponse } from "@tienda-celu/contracts";
import type { FastifyInstance } from "fastify";
import { ADMIN, STAFF, auth, call, closeAll, loginAs, makeApp, resetDb } from "./helpers.ts";

let app: FastifyInstance;
let adminToken: string;

before(async () => {
  await resetDb();
  app = await makeApp();
  adminToken = await loginAs(app, ADMIN);
});
after(() => closeAll(app));

const as = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object) =>
  call(app, { method, url, headers: auth(adminToken), ...(payload ? { payload } : {}) });
const adminList = async () => AdminSubcategoryListResponse.parse((await as("GET", "/v1/admin/subcategories")).body).items;
const publicList = async () => SubcategoryListResponse.parse((await call(app, "/v1/subcategories")).body).items;
const create = async (category: string, label: string) => {
  const res = await as("POST", "/v1/admin/subcategories", { category, label });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return AdminSubcategory.parse(res.body);
};
const product = (body: Record<string, unknown>) =>
  as("POST", "/v1/admin/products", {
    brand: "Genérico",
    images: [{ url: "https://res.cloudinary.com/demo/producto.png" }],
    variants: [{ label: "Único", priceCop: 50_000, stock: 3, condition: { type: "nuevo" } }],
    ...body,
  });
const searchIds = async (q: string) =>
  ((await call(app, `/v1/products?pageSize=60&q=${encodeURIComponent(q)}`)).body.items as { id: string }[]).map((p) => p.id);

describe("subcategorías (0.17.0)", () => {
  test("las sembradas son las del contrato, en su orden; el público no trae productCount", async () => {
    const items = await publicList();
    const expected = Object.entries(SUBCATEGORIES).flatMap(([category, list]) => list.map((s) => `${category}/${s.key}/${s.label}`));
    assert.deepEqual(items.map((s) => `${s.category}/${s.key}/${s.label}`).sort(), expected.sort());
    const cargadores = items.filter((s) => s.category === "cargadores").map((s) => s.key);
    assert.deepEqual(cargadores, SUBCATEGORIES.cargadores.map((s) => s.key));
    assert.equal("productCount" in items[0]!, false);
  });

  test("solo el admin: staff 403, sin sesión 401", async () => {
    const staffToken = await loginAs(app, STAFF);
    assert.equal((await call(app, { method: "GET", url: "/v1/admin/subcategories", headers: auth(staffToken) })).status, 403);
    assert.equal((await call(app, { method: "POST", url: "/v1/admin/subcategories", headers: auth(staffToken), payload: { category: "audio", label: "X" } })).status, 403);
    assert.equal((await call(app, "/v1/admin/subcategories")).status, 401);
  });

  test("crear: la clave sale del nombre, queda al final; nombre repetido → 409", async () => {
    const s = await create("forros", "  Estuches Antigolpes ");
    assert.equal(s.key, "estuches-antigolpes");
    assert.equal(s.label, "Estuches Antigolpes");
    assert.equal(s.position, 0);
    assert.equal(s.productCount, 0);
    const audio = await create("audio", "Micrófonos");
    assert.equal(audio.key, "microfonos");
    assert.equal(audio.position, SUBCATEGORIES.audio.length);
    const dup = await as("POST", "/v1/admin/subcategories", { category: "audio", label: "MICROFONOS" });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.details.field, "label");
    // El mismo nombre en otra categoría sí se puede
    assert.equal((await create("gaming", "Micrófonos")).key, "microfonos");
    assert.equal((await as("POST", "/v1/admin/subcategories", { category: "audio", label: "!!!" })).status, 400);
    assert.equal((await as("POST", "/v1/admin/subcategories", { category: "audio", label: "x".repeat(41) })).status, 400);
  });

  test("renombrar no cambia la clave; el producto se busca por el nombre nuevo; una clave ocupada no se repite", async () => {
    const cables = (await adminList()).find((s) => s.category === "cargadores" && s.key === "cables")!;
    const p = AdminProduct.parse((await product({ name: "Cordón trenzado 1 m", category: "cargadores", subcategory: "cables" })).body);
    const renamed = await as("PATCH", `/v1/admin/subcategories/${cables.id}`, { label: "Cables USB" });
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    assert.equal(renamed.body.key, "cables");
    assert.equal(renamed.body.label, "Cables USB");
    assert.equal(renamed.body.productCount, 1);
    assert.ok((await searchIds("cables usb")).includes(p.id));
    // Filtro por la clave de siempre
    const filtered = (await call(app, "/v1/products?category=cargadores&subcategory=cables")).body.items as { id: string }[];
    assert.ok(filtered.some((x) => x.id === p.id));
    // "Cables" otra vez: el nombre está libre, la clave "cables" no → "cables-2"
    assert.equal((await create("cargadores", "Cables")).key, "cables-2");
    // Renombrar a un nombre que ya existe → 409
    assert.equal((await as("PATCH", `/v1/admin/subcategories/${cables.id}`, { label: "power banks" })).status, 409);
    assert.equal((await as("PATCH", "/v1/admin/subcategories/no-existe", { label: "X" })).status, 404);
  });

  test("desactivar: sale del público y del selector, el producto la conserva", async () => {
    const parlantes = (await adminList()).find((s) => s.key === "parlantes")!;
    const p = AdminProduct.parse((await product({ name: "Parlante mini", category: "audio", subcategory: "parlantes" })).body);
    const off = await as("PATCH", `/v1/admin/subcategories/${parlantes.id}`, { isActive: false });
    assert.equal(off.body.isActive, false);
    assert.equal((await publicList()).some((s) => s.key === "parlantes"), false);
    assert.equal((await adminList()).find((s) => s.id === parlantes.id)!.isActive, false);
    // Un producto nuevo no puede usarla
    const bad = await product({ name: "Otro parlante", category: "audio", subcategory: "parlantes" });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.details.field, "subcategory");
    // El que ya la tenía la conserva, aunque el formulario la reenvíe
    const same = await as("PATCH", `/v1/admin/products/${p.id}`, { name: "Parlante mini 2", subcategory: "parlantes" });
    assert.equal(same.status, 200, JSON.stringify(same.body));
    assert.equal(same.body.subcategory, "parlantes");
    const sameCategory = await as("PATCH", `/v1/admin/products/${p.id}`, { category: "audio" });
    assert.equal(sameCategory.body.subcategory, "parlantes");
    // Pero cambiar de categoría la quita
    const moved = await as("PATCH", `/v1/admin/products/${p.id}`, { category: "gaming" });
    assert.equal(moved.body.subcategory, undefined);
  });

  test("una subcategoría nueva sirve para productos de su categoría y no de otra", async () => {
    await create("vidrios", "Privacidad");
    assert.equal((await product({ name: "Vidrio privacidad", category: "vidrios", subcategory: "privacidad" })).status, 201);
    assert.equal((await product({ name: "Vidrio raro", category: "forros", subcategory: "privacidad" })).status, 400);
  });

  test("reordenar: todas las de la categoría; si falta o sobra alguna → 400", async () => {
    const tablets = (await adminList()).filter((s) => s.category === "tablets");
    const reversed = tablets.map((s) => s.id).reverse();
    const res = await as("PUT", "/v1/admin/subcategories/order", { category: "tablets", ids: reversed });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(
      AdminSubcategoryListResponse.parse(res.body).items.filter((s) => s.category === "tablets").map((s) => s.id),
      reversed,
    );
    assert.deepEqual((await publicList()).filter((s) => s.category === "tablets").map((s) => s.id), reversed);
    assert.equal((await as("PUT", "/v1/admin/subcategories/order", { category: "tablets", ids: reversed.slice(1) })).status, 400);
    assert.equal((await as("PUT", "/v1/admin/subcategories/order", { category: "tablets", ids: [...reversed, reversed[0]] })).status, 400);
    const other = (await adminList()).find((s) => s.category === "audio")!.id;
    assert.equal((await as("PUT", "/v1/admin/subcategories/order", { category: "tablets", ids: [reversed[0], other] })).status, 400);
  });

  test("borrar: 409 si tiene productos; sin productos se borra", async () => {
    const ipad = (await adminList()).find((s) => s.key === "ipad")!;
    await product({ name: "iPad 10", category: "tablets", subcategory: "ipad", brand: "Apple" });
    const used = await as("DELETE", `/v1/admin/subcategories/${ipad.id}`);
    assert.equal(used.status, 409);
    assert.equal(used.body.error.details.productCount, 1);
    const drones = (await adminList()).find((s) => s.key === "drones")!;
    assert.equal((await as("DELETE", `/v1/admin/subcategories/${drones.id}`)).status, 200);
    assert.equal((await adminList()).some((s) => s.id === drones.id), false);
    assert.equal((await as("DELETE", `/v1/admin/subcategories/${drones.id}`)).status, 404);
  });
});
