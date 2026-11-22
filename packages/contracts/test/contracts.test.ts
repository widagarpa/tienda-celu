import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ChatRequest,
  ChatStreamEvent,
  CheckoutRequest,
  ColombianMobile,
  PhoneModel,
  Product,
  ProductListQuery,
  buildPath,
  endpoints,
} from "../src/index.ts";
import { phoneModels, products } from "../src/fixtures.ts";

test("los fixtures cumplen el contrato", () => {
  for (const m of phoneModels) PhoneModel.parse(m);
  for (const p of products) Product.parse(p);
});

test("los accesorios de los fixtures apuntan a modelos existentes", () => {
  const ids = new Set(phoneModels.map((m) => m.id));
  for (const p of products) {
    for (const id of p.compatibleModelIds ?? []) assert.ok(ids.has(id), `${p.slug} → ${id}`);
    if (p.phoneModelId) assert.ok(ids.has(p.phoneModelId), `${p.slug} → ${p.phoneModelId}`);
  }
});

test("reacondicionado exige grado y batería", () => {
  const base = products[0]!.variants[0]!;
  const bad = { ...base, condition: { type: "reacondicionado", grade: "A" } };
  assert.equal(Product.shape.variants.element.safeParse(bad).success, false);
});

test("WhatsApp colombiano se normaliza", () => {
  assert.equal(ColombianMobile.parse("+57 300 123 4567"), "3001234567");
  assert.equal(ColombianMobile.parse("57-3001234567"), "3001234567");
  assert.equal(ColombianMobile.safeParse("6012345678").success, false); // fijo, no celular
  assert.equal(ColombianMobile.safeParse("300123").success, false);
});

test("la query de catálogo convierte texto a números y aplica defaults", () => {
  const q = ProductListQuery.parse({ page: "2", minPriceCop: "10000", category: "forros" });
  assert.equal(q.page, 2);
  assert.equal(q.pageSize, 24);
  assert.equal(q.minPriceCop, 10000);
  assert.equal(q.sort, "relevancia");
});

test("checkout válido y checkout sin aceptar términos", () => {
  const ok = {
    customer: { name: "Laura Gómez", whatsapp: "300 123 4567" },
    shipping: { department: "Antioquia", city: "Medellín", address: "Calle 10 # 43-20" },
    items: [{ variantId: "var_vidrio9d_ip13", quantity: 2 }],
    paymentMethod: "contraentrega",
    acceptsTerms: true,
  };
  assert.equal(CheckoutRequest.parse(ok).customer.whatsapp, "3001234567");
  assert.equal(CheckoutRequest.safeParse({ ...ok, acceptsTerms: false }).success, false);
});

test("chat: el último mensaje debe ser del usuario", () => {
  const ok = { sessionId: "abcdefgh12", messages: [{ role: "user", content: "¿Tienen vidrio para iPhone 13?" }] };
  assert.equal(ChatRequest.safeParse(ok).success, true);
  const bad = { ...ok, messages: [...ok.messages, { role: "assistant", content: "Sí" }] };
  assert.equal(ChatRequest.safeParse(bad).success, false);
  assert.equal(ChatStreamEvent.safeParse({ type: "text", delta: "Hola" }).success, true);
});

test("buildPath rellena parámetros y falla si falta uno", () => {
  assert.equal(buildPath(endpoints.getProduct.path, { slug: "control-ps5" }), "/v1/products/control-ps5");
  assert.throws(() => buildPath(endpoints.trackOrder.path));
});

test("0.2.0: ProductSummary acepta phoneModelId y compatibleModelIds opcionales", async () => {
  const { ProductSummary } = await import("../src/index.ts");
  const base = {
    id: "p1",
    slug: "forro-x",
    name: "Forro",
    category: "forros",
    brand: "Genérico",
    imageUrl: "https://placehold.co/1.png",
    minPriceCop: 25000,
    inStock: true,
    conditions: ["nuevo"],
    isFeatured: false,
  };
  assert.equal(ProductSummary.safeParse(base).success, true); // sigue siendo retrocompatible
  assert.equal(ProductSummary.safeParse({ ...base, compatibleModelIds: ["pm_iphone13"] }).success, true);
});

test("admin: login normaliza el correo y los booleanos de query se leen bien", async () => {
  const { AdminLoginRequest, InventoryQuery, AdminProductUpdate, adminEndpoints } = await import("../src/index.ts");
  assert.equal(AdminLoginRequest.parse({ email: "  Admin@Tienda.CO ", password: "x" }).email, "admin@tienda.co");
  assert.equal(InventoryQuery.parse({ lowStockOnly: "false" }).lowStockOnly, false);
  assert.equal(InventoryQuery.parse({ lowStockOnly: "true" }).lowStockOnly, true);
  // PATCH parcial: lo que no llega no aparece (no se pisa con defaults)
  assert.deepEqual(AdminProductUpdate.parse({ name: "Nuevo nombre" }), { name: "Nuevo nombre" });
  for (const e of Object.values(adminEndpoints)) assert.match(e.path, /^\/v1\/admin\//);
});

test("0.3.0: retoma, entrega y filtro por sistema operativo", async () => {
  const c = await import("../src/index.ts");
  assert.equal(c.ProductListQuery.parse({ os: "android" }).os, "android");
  assert.equal(c.ProductListQuery.safeParse({ os: "windows" }).success, false);
  // Retrocompatible: un checkout de 0.2.0 sigue siendo válido.
  const base = {
    customer: { name: "Laura Gómez", whatsapp: "3001234567" },
    shipping: { department: "Antioquia", city: "Medellín", address: "Calle 10 # 43-20" },
    items: [{ variantId: "v1", quantity: 1 }],
    paymentMethod: "contraentrega",
    acceptsTerms: true,
  };
  assert.equal(c.CheckoutRequest.safeParse(base).success, true);
  assert.equal(c.CheckoutRequest.parse({ ...base, fulfillmentMethod: "recoger_en_tienda" }).fulfillmentMethod, "recoger_en_tienda");

  const answers = { turnsOn: true, screen: "perfecta", body: "marcas_leves", biometricsWork: true, camerasWork: true, accountRemoved: true };
  const form = {
    phoneModelId: "pm_iphone11",
    storageGb: 64,
    answers,
    customer: { name: "Andrés", whatsapp: "+57 315 000 1122" },
    valuationMode: "en_tienda",
    handover: "en_tienda",
    preferredDate: "2026-11-25",
    acceptsTerms: true,
  };
  assert.equal(c.TradeInCreateRequest.parse(form).customer.whatsapp, "3150001122");
  assert.equal(c.TradeInCreateRequest.safeParse({ ...form, imei: "123" }).success, false);
  assert.equal(c.TradeInCreateRequest.safeParse({ ...form, answers: { ...answers, screen: "rajada" } }).success, false);
  for (const e of Object.values(c.tradeInEndpoints)) assert.match(e.path, /^\/v1\//);
});

test("0.5.0: pagos en línea (Wompi) opcionales y retrocompatibles", async () => {
  const c = await import("../src/index.ts");
  const ev = {
    event: "transaction.updated",
    data: { transaction: { id: "1", reference: "TC-ABC234-1", status: "APPROVED", amount_in_cents: 100 } },
    environment: "test",
    signature: { properties: ["transaction.id"], checksum: "X" },
    timestamp: 1700000000,
    campo_nuevo_de_wompi: true,
  };
  assert.equal(c.WompiEvent.safeParse(ev).success, true); // acepta campos nuevos
  assert.equal(c.PaymentSummary.safeParse({ provider: "wompi", status: "DECLINED", expiresAt: "2026-11-22T10:00:00.000Z" }).success, true);
  assert.equal(c.RetryPaymentRequest.parse({ whatsapp: "+57 300 123 4567" }).whatsapp, "3001234567");
  for (const e of Object.values(c.paymentEndpoints)) assert.match(e.path, /^\/v1\//);
});
