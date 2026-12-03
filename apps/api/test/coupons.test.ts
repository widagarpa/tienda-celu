/** API-12: cupones (panel admin, cotización y checkout). */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { AdminCoupon, AdminCouponListResponse, CartQuote, CheckoutResponse } from "@tienda-celu/contracts";
import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { claimCouponTx } from "../src/modules/orders/coupons.ts";
import { ADMIN, STAFF, auth, call, closeAll, loginAs, makeApp, resetDb, validCheckout } from "./helpers.ts";

let app: FastifyInstance;
let db: PrismaClient;
let adminToken: string;

before(async () => {
  db = await resetDb();
  app = await makeApp((c) => ({ ...c, store: { ...c.store, address: "Carrera 7 # 17-60" } })); // retoma = recoger en tienda
  adminToken = await loginAs(app, ADMIN);
});
after(() => closeAll(app));

const VIDRIO = "var_vidrio9d_ip13"; // $15.000, stock 30
const DAY = 24 * 3_600_000;
const as = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  call(app, { method, url, headers: auth(adminToken), ...(payload ? { payload } : {}) });
const create = async (payload: object) => {
  const res = await as("POST", "/v1/admin/coupons", payload);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return AdminCoupon.parse(res.body);
};
const quote = async (couponCode: string, quantity = 2, extra: object = {}) =>
  CartQuote.parse((await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items: [{ variantId: VIDRIO, quantity }], couponCode, ...extra } })).body);
const buy = (couponCode: string, whatsapp = "3001234567", quantity = 2) =>
  call(app, {
    method: "POST",
    url: "/v1/checkout",
    payload: { ...validCheckout([{ variantId: VIDRIO, quantity }]), customer: { name: "Laura Gómez", whatsapp }, couponCode },
  });

describe("cupones en el panel (solo admin)", () => {
  test("crear, listar, editar y desactivar", async () => {
    const staffToken = await loginAs(app, STAFF);
    assert.equal((await call(app, { method: "GET", url: "/v1/admin/coupons", headers: auth(staffToken) })).status, 403);
    assert.equal((await call(app, { method: "GET", url: "/v1/admin/coupons" })).status, 401);

    const c = await create({ code: " navidad10 ", type: "porcentaje", value: 10, description: "Campaña diciembre", maxUses: 50 });
    assert.equal(c.code, "NAVIDAD10");
    assert.equal(c.status, "vigente");
    assert.equal(c.usedCount, 0);
    assert.equal((await as("POST", "/v1/admin/coupons", { code: "NAVIDAD10", type: "monto", value: 5000 })).status, 409);

    const over = await as("POST", "/v1/admin/coupons", { code: "MUCHO", type: "porcentaje", value: 150 });
    assert.equal(over.status, 400);
    assert.equal(over.body.error.details.field, "value");
    const backwards = await as("POST", "/v1/admin/coupons", {
      code: "AL-REVES",
      type: "monto",
      value: 5000,
      startsAt: "2026-12-10T00:00:00-05:00",
      endsAt: "2026-12-01T00:00:00-05:00",
    });
    assert.equal(backwards.status, 400);
    assert.equal(backwards.body.error.details.field, "endsAt");

    const edited = await as("PATCH", `/v1/admin/coupons/${c.id}`, { value: 15, maxUses: null, description: null });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.value, 15);
    assert.equal(edited.body.maxUses, undefined);
    assert.equal(edited.body.description, undefined);
    // Pasar a monto con valor 15 es válido; pasar a porcentaje un valor de $5.000 no.
    assert.equal((await as("PATCH", `/v1/admin/coupons/${c.id}`, { type: "monto", value: 5000 })).status, 200);
    assert.equal((await as("PATCH", `/v1/admin/coupons/${c.id}`, { type: "porcentaje" })).status, 400);

    const off = await as("PATCH", `/v1/admin/coupons/${c.id}`, { isActive: false });
    assert.equal(off.body.status, "inactivo");
    assert.equal((await as("PATCH", "/v1/admin/coupons/no-existe", { isActive: false })).status, 404);

    const list = AdminCouponListResponse.parse((await as("GET", "/v1/admin/coupons")).body);
    assert.deepEqual(list.items.map((i) => i.code), ["NAVIDAD10"]);
  });
});

describe("cupones en la cotización y el checkout", () => {
  test("un cupón vigente descuenta en la cotización y en el pedido", async () => {
    await create({ code: "DIEZ", type: "porcentaje", value: 10 });
    const q = await quote("diez");
    assert.equal(q.subtotalCop, 30_000);
    assert.deepEqual(q.coupon, { code: "DIEZ", discountCop: 3_000 });
    assert.equal(q.discountCop, 3_000);
    assert.equal(q.totalCop, 30_000 + q.shippingCop - 3_000);
    assert.equal(q.couponError, undefined);

    const res = await buy("diez");
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { order, whatsappUrl } = CheckoutResponse.parse(res.body);
    assert.equal(order.couponCode, "DIEZ");
    assert.equal(order.discountCop, 3_000);
    assert.equal(order.totalCop, q.totalCop);
    assert.match(decodeURIComponent(whatsappUrl!), /Cupón: DIEZ/);
    assert.equal((await db.coupon.findUniqueOrThrow({ where: { code: "DIEZ" } })).usedCount, 1);
  });

  test("monto fijo: no pasa del subtotal ni descuenta el envío", async () => {
    await create({ code: "GRANDE", type: "monto", value: 100_000 });
    const q = await quote("GRANDE", 1);
    assert.equal(q.discountCop, 15_000);
    assert.equal(q.totalCop, q.shippingCop);
  });

  test("vencido, programado, inactivo, inexistente y bajo el mínimo: error claro", async () => {
    await create({ code: "VIEJO", type: "monto", value: 5000, endsAt: new Date(Date.now() - DAY).toISOString() });
    await create({ code: "FUTURO", type: "monto", value: 5000, startsAt: new Date(Date.now() + 3 * DAY).toISOString() });
    await create({ code: "APAGADO", type: "monto", value: 5000, isActive: false });
    await create({ code: "MINIMO", type: "monto", value: 5000, minSubtotalCop: 100_000 });

    const cases: [string, RegExp][] = [
      ["VIEJO", /El cupón VIEJO venció el \d+ de \w+ de 20\d\d\./],
      ["FUTURO", /El cupón FUTURO empieza a regir el/],
      ["APAGADO", /El cupón APAGADO no está activo\./],
      ["NOEXISTE", /El cupón NOEXISTE no existe/],
      ["MINIMO", /aplica en compras desde \$ 100\.000/],
    ];
    for (const [code, message] of cases) {
      const q = await quote(code);
      assert.equal(q.discountCop, 0, code);
      assert.equal(q.coupon, undefined, code);
      assert.match(q.couponError ?? "", message);
      assert.ok(q.warnings.includes(q.couponError!));
      const res = await buy(code);
      assert.equal(res.status, 400, code);
      assert.match(res.body.error.message, message);
    }
    // Ningún pedido fallido se quedó con stock ni usos.
    assert.equal((await db.coupon.findUniqueOrThrow({ where: { code: "MINIMO" } })).usedCount, 0);
  });

  test("agotado: el último uso lo gana un solo pedido, y cancelar lo devuelve", async () => {
    const c = await create({ code: "UNO", type: "monto", value: 2_000, maxUses: 1 });
    const [a, b] = await Promise.all([buy("UNO", "3001110001"), buy("UNO", "3001110002")]);
    // 409 si chocan en el UPDATE condicional; 400 si el segundo ya lee el cupón agotado.
    const statuses = [a.status, b.status].toSorted();
    assert.equal(statuses[0], 201);
    assert.ok([400, 409].includes(statuses[1]!), JSON.stringify([a.body, b.body]));
    const lost = a.status === 201 ? b : a;
    assert.match(lost.body.error.message, /El cupón UNO ya se agotó/);
    assert.match((await quote("UNO")).couponError ?? "", /ya se agotó/);
    // Un pedido que leyó el cupón antes del último uso choca en el UPDATE condicional: 409.
    const stale = { ...(await db.coupon.findUniqueOrThrow({ where: { id: c.id } })), usedCount: 0 };
    await assert.rejects(db.$transaction((tx) => claimCouponTx(tx, stale, "3001110003", 30_000)), { code: "CONFLICT", message: /ya se agotó/ });
    assert.equal((await as("GET", "/v1/admin/coupons")).body.items.find((i: AdminCoupon) => i.id === c.id).status, "agotado");

    const won = CheckoutResponse.parse((a.status === 201 ? a : b).body).order;
    const cancel = await as("PATCH", `/v1/admin/orders/${won.code}/status`, { status: "cancelado" });
    assert.equal(cancel.status, 200);
    assert.equal((await db.coupon.findUniqueOrThrow({ where: { id: c.id } })).usedCount, 0);
    assert.deepEqual((await quote("UNO")).coupon, { code: "UNO", discountCop: 2_000 });
  });

  test("límite por WhatsApp", async () => {
    await create({ code: "PORPERSONA", type: "monto", value: 1_000, maxUsesPerWhatsapp: 1 });
    assert.equal((await buy("PORPERSONA", "3002220001")).status, 201);
    const again = await buy("PORPERSONA", "+57 300 222 0001");
    assert.equal(again.status, 400);
    assert.match(again.body.error.message, /Ya usaste el cupón PORPERSONA con este WhatsApp/);
    assert.equal((await buy("PORPERSONA", "3002220002")).status, 201);
    assert.equal((await db.coupon.findUniqueOrThrow({ where: { code: "PORPERSONA" } })).usedCount, 2);
  });

  test("cupón y retoma se suman sin pasar del subtotal", async () => {
    await create({ code: "COMBO", type: "porcentaje", value: 50 });
    const pm = await db.phoneModel.findFirstOrThrow();
    const customer = await db.customer.upsert({ where: { whatsapp: "3003330001" }, create: { whatsapp: "3003330001", name: "Ana" }, update: {} });
    await db.tradeInRequest.create({
      data: {
        code: "RT-COMBO1",
        status: "aceptada",
        finalOfferCop: 20_000,
        valuationMode: "en_linea",
        handover: "en_tienda",
        phoneModelId: pm.id,
        storageGb: 128,
        answers: {},
        adjustments: [],
        baseValueCop: 20_000,
        estimateCop: 20_000,
        minEstimateCop: 20_000,
        customerId: customer.id,
        customerName: "Ana",
        customerWhatsapp: "3003330001",
        expiresAt: new Date(Date.now() + 7 * DAY),
      },
    });
    // Subtotal $30.000: cupón 50 % = $15.000; la retoma de $20.000 solo cubre los $15.000 que quedan.
    const q = await quote("COMBO", 2, { tradeInCode: "RT-COMBO1" });
    assert.deepEqual(q.coupon, { code: "COMBO", discountCop: 15_000 });
    assert.equal(q.discountCop, 30_000);
    assert.equal(q.totalCop, q.shippingCop);
    const res = await call(app, {
      method: "POST",
      url: "/v1/checkout",
      payload: { ...validCheckout([{ variantId: VIDRIO, quantity: 2 }]), customer: { name: "Ana", whatsapp: "3003330001" }, couponCode: "COMBO", tradeInCode: "RT-COMBO1", fulfillmentMethod: "recoger_en_tienda" },
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { order } = CheckoutResponse.parse(res.body);
    assert.equal(order.discountCop, 30_000);
    assert.equal(order.totalCop, order.shippingCop);
  });
});
