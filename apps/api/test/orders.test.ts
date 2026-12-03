/** API-05 / API-06: cotización, checkout (stock atómico) y rastreo. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { CartQuote, CheckoutResponse, OrderTracking } from "@tienda-celu/contracts";
import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { expireUnpaidOrders } from "../src/modules/payments/service.ts";
import { call, closeAll, makeApp, resetDb, trackDetail, validCheckout } from "./helpers.ts";

let app: FastifyInstance;
let db: PrismaClient;

before(async () => {
  db = await resetDb();
  app = await makeApp();
});
after(() => closeAll(app));

const stockOf = async (id: string) => (await db.variant.findUniqueOrThrow({ where: { id } })).stock;
const setStock = (id: string, stock: number) => db.variant.update({ where: { id }, data: { stock } });
const checkout = (payload: unknown) => call(app, { method: "POST", url: "/v1/checkout", payload: payload as object });

describe("cotización POST /v1/cart/quote", () => {
  test("precios actuales, envío provisional y avisos", async () => {
    const res = await call(app, {
      method: "POST",
      url: "/v1/cart/quote",
      payload: {
        items: [
          { variantId: "var_vidrio9d_ip13", quantity: 2 },
          { variantId: "var_forro_ip13_lila", quantity: 1 }, // stock 0
          { variantId: "no-existe", quantity: 1 },
        ],
        couponCode: "BIENVENIDA",
      },
    });
    assert.equal(res.status, 200);
    const q = CartQuote.parse(res.body);
    assert.equal(q.lines.length, 2);
    assert.equal(q.lines[0]!.lineTotalCop, 30_000);
    assert.equal(q.subtotalCop, 30_000 + 25_000);
    assert.equal(q.shippingCop, 5_000); // < $200.000, zona Pereira
    assert.equal(q.totalCop, 55_000 + 5_000);
    assert.ok(q.warnings.some((w) => w.includes("se agotó")));
    assert.ok(q.warnings.some((w) => w.includes("ya no está disponible")));
    assert.ok(q.warnings.includes("El cupón BIENVENIDA no existe. Revisa que esté bien escrito."));
  });

  test("envío gratis desde $200.000 y aviso de pocas unidades", async () => {
    const q = CartQuote.parse(
      (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items: [{ variantId: "var_ps5_blanco", quantity: 5 }] } })).body,
    );
    assert.equal(q.shippingCop, 0);
    assert.equal(q.lines[0]!.available, 3);
    assert.ok(q.warnings.includes("Solo quedan 3 de Control PS5 DualSense (Blanco)."));
  });

  test("domicilio por zona: precio por zona o por ciudad, y fuera de zona avisa", async () => {
    const quote = async (extra: object) =>
      (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items: [{ variantId: "var_vidrio9d_ip13", quantity: 1 }], ...extra } })).body;
    assert.equal((await quote({})).shippingCop, 5_000);
    assert.equal((await quote({ zone: "dosquebradas" })).shippingCop, 10_000);
    assert.equal((await quote({ city: " Santa  Rosa de Cabal " })).shippingCop, 15_000);
    const lejos = await quote({ city: "Bogotá" });
    assert.ok(lejos.warnings.some((w: string) => /solo hacemos domicilios/.test(w)));
    const store = (await call(app, { method: "GET", url: "/v1/store" })).body;
    assert.deepEqual(store.shippingZones.map((z: { priceCop: number }) => z.priceCop), [5_000, 10_000, 15_000]);
  });

  test("checkout fuera de las zonas → 400; con zona cobra su precio", async () => {
    const items = [{ variantId: "var_vidrio9d_ip11", quantity: 1 }];
    const base = validCheckout(items);
    const lejos = await call(app, { method: "POST", url: "/v1/checkout", payload: { ...base, shipping: { ...base.shipping, city: "Bogotá" } } });
    assert.equal(lejos.status, 400);
    assert.match(lejos.body.error.message, /solo hacemos domicilios/);
    const ok = await call(app, { method: "POST", url: "/v1/checkout", payload: { ...base, shipping: { ...base.shipping, zone: "cercanias" } } });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.order.shippingCop, 15_000);
  });

  test("el domicilio gratis sale de la configuración", async () => {
    const custom = await makeApp((c) => ({ ...c, shipping: { freeFromCop: 10_000 } }));
    const q = (await call(custom, { method: "POST", url: "/v1/cart/quote", payload: { items: [{ variantId: "var_vidrio9d_ip13", quantity: 1 }] } })).body;
    assert.equal(q.shippingCop, 0);
    await custom.close();
  });

  test("carrito vacío → envío 0", async () => {
    const q = (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items: [] } })).body;
    assert.equal(q.totalCop, 0);
    assert.equal(q.shippingCop, 0);
  });
});

describe("checkout POST /v1/checkout", () => {
  beforeEach(async () => {
    await setStock("var_vidrio9d_ip13", 30);
    await setStock("var_ip13_128_negro_a", 1);
  });

  test("crea el pedido, congela precios y descuenta stock", async () => {
    const res = await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 2 }], "transferencia"));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { order, payment, whatsappUrl } = CheckoutResponse.parse(res.body);
    assert.match(order.code, /^TC-[A-HJ-NP-Z2-9]{6}$/); // sin O/0/I/1
    assert.equal(order.status, "pendiente");
    assert.equal(order.statusHistory.length, 1);
    assert.equal(order.customer.whatsapp, "3001234567");
    assert.equal(order.items[0]!.unitPriceCop, 15_000);
    assert.equal(order.subtotalCop, 30_000);
    assert.equal(order.shippingCop, 5_000);
    assert.equal(order.totalCop, 35_000);
    assert.equal(await stockOf("var_vidrio9d_ip13"), 28);

    assert.equal(payment.method, "transferencia");
    if (payment.method === "transferencia") {
      assert.equal(payment.uploadProofUrl, `/pedido/${order.code}`);
      assert.match(payment.instructions, /\$ 35\.000/);
      assert.match(payment.instructions, new RegExp(order.code));
    }
    assert.ok(whatsappUrl?.startsWith("https://wa.me/"));
    assert.match(decodeURIComponent(whatsappUrl!), new RegExp(order.code));

    // Cliente guardado por WhatsApp y movimiento de inventario registrado.
    const customer = await db.customer.findUniqueOrThrow({ where: { whatsapp: "3001234567" } });
    assert.equal(customer.name, "Laura Gómez");
    const mov = await db.inventoryMovement.findFirst({ where: { variantId: "var_vidrio9d_ip13", reason: "venta" } });
    assert.equal(mov?.delta, -2);
    assert.equal(mov?.stockAfter, 28);

    // El precio queda congelado aunque la tienda lo cambie después.
    await db.variant.update({ where: { id: "var_vidrio9d_ip13" }, data: { priceCop: 99_000 } });
    const item = await db.orderItem.findFirstOrThrow({ where: { order: { code: order.code } } });
    assert.equal(item.unitPriceCop, 15_000);
    await db.variant.update({ where: { id: "var_vidrio9d_ip13" }, data: { priceCop: 15_000 } });
  });

  test("contraentrega: instrucciones de pago en efectivo; número de la tienda en el link", async () => {
    const withNumber = await makeApp((c) => ({ ...c, store: { ...c.store, whatsappNumber: "573001112233" } }));
    const res = await call(withNumber, {
      method: "POST",
      url: "/v1/checkout",
      payload: validCheckout([{ variantId: "var_ip13_128_negro_a", quantity: 1 }]),
    });
    assert.equal(res.status, 201);
    const body = CheckoutResponse.parse(res.body);
    assert.equal(body.payment.method, "contraentrega");
    assert.equal(body.order.shippingCop, 0); // > $200.000
    assert.ok(body.whatsappUrl?.startsWith("https://wa.me/573001112233?text="));
    await withNumber.close();
  });

  test("líneas repetidas de la misma variante se unen", async () => {
    const res = await checkout(
      validCheckout([
        { variantId: "var_vidrio9d_ip13", quantity: 1 },
        { variantId: "var_vidrio9d_ip13", quantity: 2 },
      ]),
    );
    assert.equal(res.status, 201);
    assert.equal(res.body.order.items.length, 1);
    assert.equal(res.body.order.items[0].quantity, 3);
    assert.equal(await stockOf("var_vidrio9d_ip13"), 27);
  });

  test("sin stock → 409 OUT_OF_STOCK con detalle y sin descontar nada", async () => {
    await setStock("var_vidrio_priv_ip13", 2);
    const res = await checkout(
      validCheckout([
        { variantId: "var_vidrio9d_ip13", quantity: 1 },
        { variantId: "var_vidrio_priv_ip13", quantity: 3 },
      ]),
    );
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "OUT_OF_STOCK");
    assert.equal(res.body.error.message, "Solo quedan 2 de Vidrio templado 9D (Privacidad (antiespía)).");
    assert.deepEqual(res.body.error.details, { variantId: "var_vidrio_priv_ip13", available: 2 });
    // Transacción revertida: el vidrio 9D que sí tenía stock no se descontó.
    assert.equal(await stockOf("var_vidrio9d_ip13"), 30);
    assert.equal(await stockOf("var_vidrio_priv_ip13"), 2);

    const agotado = await checkout(validCheckout([{ variantId: "var_forro_ip13_lila", quantity: 1 }]));
    assert.equal(agotado.status, 409);
    assert.match(agotado.body.error.message, /se agotó/);
    assert.equal(agotado.body.error.details.available, 0);
  });

  test("concurrencia: dos compras simultáneas de la última unidad → solo una gana", async () => {
    await setStock("var_ip13_128_negro_a", 1);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => checkout(validCheckout([{ variantId: "var_ip13_128_negro_a", quantity: 1 }]))),
    );
    const statuses = results.map((r) => r.status).toSorted();
    assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
    assert.equal(await stockOf("var_ip13_128_negro_a"), 0);
    const orders = await db.orderItem.count({ where: { variantId: "var_ip13_128_negro_a" } });
    assert.ok(orders >= 1);
  });

  test("producto inexistente o desactivado → 404", async () => {
    const res = await checkout(validCheckout([{ variantId: "var_que_no_existe", quantity: 1 }]));
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "NOT_FOUND");
    await db.variant.update({ where: { id: "var_pop_dorado" }, data: { isActive: false } });
    assert.equal((await checkout(validCheckout([{ variantId: "var_pop_dorado", quantity: 1 }]))).status, 404);
    await db.variant.update({ where: { id: "var_pop_dorado" }, data: { isActive: true } });
  });

  test("Wompi / Mercado Pago aún no → 400 claro", async () => {
    for (const method of ["wompi", "mercadopago"]) {
      const res = await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }], method));
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, "VALIDATION_ERROR");
      assert.match(res.body.error.message, /aún no está disponible/);
    }
    assert.equal(await stockOf("var_vidrio9d_ip13"), 30);
  });

  test("validación: WhatsApp no colombiano, sin aceptar términos, carrito vacío", async () => {
    const base = validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }]);
    const badPhone = await checkout({ ...base, customer: { ...base.customer, whatsapp: "6012345678" } });
    assert.equal(badPhone.status, 400);
    assert.ok(
      badPhone.body.error.details.fields.some(
        (f: { field: string; message: string }) => f.field === "body.customer.whatsapp" && /WhatsApp inválido/.test(f.message),
      ),
    );
    assert.equal((await checkout({ ...base, acceptsTerms: false })).status, 400);
    assert.equal((await checkout({ ...base, items: [] })).status, 400);
  });
});

describe("rastreo /v1/orders/track/:code", () => {
  test("con solo el código: estado y fechas, sin productos, total, ciudad ni notas; acepta minúsculas", async () => {
    await setStock("var_carg25w", 15);
    const created = await checkout(validCheckout([{ variantId: "var_carg25w", quantity: 1 }]));
    const code: string = created.body.order.code;
    const res = await call(app, `/v1/orders/track/${code.toLowerCase()}`);
    assert.equal(res.status, 200);
    const t = OrderTracking.parse(res.body);
    assert.equal(t.code, code);
    assert.equal(t.status, "pendiente");
    assert.equal(t.detailHidden, true);
    assert.equal(t.items, undefined);
    assert.equal(t.totalCop, undefined);
    assert.equal(t.city, undefined);
    assert.ok(t.statusHistory.every((h) => h.note === undefined));
    const raw = JSON.stringify(res.body);
    assert.doesNotMatch(raw, /Laura|3001234567|Calle 10|Poblado|example\.com|Pereira|Cargador/);
  });

  test("con el WhatsApp del pedido: el detalle; con otro WhatsApp, el mismo 404 que un código inexistente", async () => {
    const created = await checkout(validCheckout([{ variantId: "var_carg25w", quantity: 1 }]));
    const code: string = created.body.order.code;
    const detail = (whatsapp: string, c = code) => call(app, { method: "POST", url: `/v1/orders/track/${c.toLowerCase()}`, payload: { whatsapp } });
    const res = await detail("+57 300 123 4567");
    assert.equal(res.status, 200);
    const t = OrderTracking.parse(res.body);
    assert.equal(t.detailHidden, undefined);
    assert.equal(t.city, "Pereira");
    assert.deepEqual(t.items, [{ productName: "Cargador carga rápida 25W tipo C", variantLabel: "Cabezal + cable C a C", quantity: 1 }]);
    assert.match(t.statusHistory[0]!.note!, /Pedido creado/);
    assert.doesNotMatch(JSON.stringify(res.body), /Laura|3001234567|Calle 10|Poblado|example\.com/);
    const wrong = await detail("3109998877");
    const missing = await detail("3001234567", "TC-ZZZZZZ");
    assert.equal(wrong.status, 404);
    assert.deepEqual(wrong.body, missing.body);
    assert.equal((await detail("123")).status, 400);
  });

  test("código inexistente o mal escrito → 404", async () => {
    assert.equal((await call(app, "/v1/orders/track/TC-ZZZZZZ")).status, 404);
    const bad = await call(app, "/v1/orders/track/hola");
    assert.equal(bad.status, 404);
    assert.equal(bad.body.error.code, "NOT_FOUND");
  });
});

describe("pedidos sin pagar no acaparan el stock (API-14)", () => {
  const age = (code: string, hours: number) =>
    db.order.update({ where: { code }, data: { createdAt: new Date(Date.now() - hours * 3_600_000) } });
  const trackStatus = async (code: string) => OrderTracking.parse((await trackDetail(app, code)).body);

  test("líneas repetidas no pasan el tope de 20 unidades por producto", async () => {
    await setStock("var_vidrio9d_ip13", 60);
    const res = await checkout(
      validCheckout([
        { variantId: "var_vidrio9d_ip13", quantity: 20 },
        { variantId: "var_vidrio9d_ip13", quantity: 1 },
      ]),
    );
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /Máximo 20 unidades/);
    assert.deepEqual(res.body.error.details, { variantId: "var_vidrio9d_ip13", max: 20 });
    assert.equal(await stockOf("var_vidrio9d_ip13"), 60);
    const q = (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items: [{ variantId: "var_vidrio9d_ip13", quantity: 20 }, { variantId: "var_vidrio9d_ip13", quantity: 5 }] } })).body;
    assert.ok(q.warnings.some((w: string) => w.startsWith("Máximo 20 unidades")));
  });

  test("transferencia: sin comprobante en 24 h se cancela y devuelve el stock; con comprobante no", async () => {
    await setStock("var_vidrio9d_ip13", 30);
    const sinPago = (await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 5 }], "transferencia"))).body.order.code;
    const conComprobante = (await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 3 }], "transferencia"))).body.order.code;
    const withProof = await db.order.findUniqueOrThrow({ where: { code: conComprobante } });
    await db.paymentProof.create({ data: { orderId: withProof.id, storageKey: "x.jpg", contentType: "image/jpeg", sizeBytes: 10 } });
    assert.equal(await stockOf("var_vidrio9d_ip13"), 22);

    await age(sinPago, 23);
    await age(conComprobante, 30);
    assert.deepEqual(await expireUnpaidOrders(db, app.config), []); // 23 h: todavía en plazo
    await age(sinPago, 25);
    assert.deepEqual(await expireUnpaidOrders(db, app.config), [sinPago]);

    const t = await trackStatus(sinPago);
    assert.equal(t.status, "cancelado");
    assert.match(t.statusHistory.at(-1)!.note!, /No recibimos el comprobante a tiempo/);
    assert.equal(await stockOf("var_vidrio9d_ip13"), 27);
    assert.equal((await trackStatus(conComprobante)).status, "pendiente");
  });

  test("contraentrega: si nadie la despacha en 24 h se cancela; despachada no", async () => {
    await setStock("var_vidrio9d_ip13", 30);
    const olvidado = (await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 4 }]))).body.order.code;
    const despachado = (await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 2 }]))).body.order.code;
    await db.order.update({ where: { code: despachado }, data: { status: "enviado" } });
    await age(olvidado, 23);
    assert.deepEqual(await expireUnpaidOrders(db, app.config), []);
    await age(olvidado, 25);
    await age(despachado, 25);
    assert.deepEqual(await expireUnpaidOrders(db, app.config), [olvidado]);
    assert.match((await trackStatus(olvidado)).statusHistory.at(-1)!.note!, /No pudimos confirmar el pedido a tiempo/);
    assert.equal(await stockOf("var_vidrio9d_ip13"), 28);
  });

  test("plazo en 0 = no vence; el aviso del plazo sale en las instrucciones de transferencia", async () => {
    await setStock("var_vidrio9d_ip13", 30);
    const res = await checkout(validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }], "transferencia"));
    assert.match(res.body.payment.instructions, /Te apartamos los productos 24 horas/);
    await age(res.body.order.code, 500);
    const off = { ...app.config, orderHold: { transferenciaHours: 0, contraentregaHours: 0 } };
    assert.deepEqual(await expireUnpaidOrders(db, off), []);
  });
});

describe("topes contra pedidos falsos (revisión de seguridad M1)", () => {
  const order = (whatsapp: string) => ({
    ...validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }]),
    customer: { name: "Prueba Tope", whatsapp },
  });

  test("el tercer pedido pendiente con el mismo WhatsApp → 409 y no toca el stock", async () => {
    await setStock("var_vidrio9d_ip13", 30);
    const limited = await makeApp((c) => ({ ...c, orderLimits: { pendingPerWhatsapp: 2, perIpPerDay: 0 } }));
    const send = (whatsapp: string) => call(limited, { method: "POST", url: "/v1/checkout", payload: order(whatsapp) });
    assert.equal((await send("3119990001")).status, 201);
    assert.equal((await send("3119990001")).status, 201);
    const before = await stockOf("var_vidrio9d_ip13");
    const third = await send("3119990001");
    assert.equal(third.status, 409);
    assert.match(third.body.error.message, /pendientes/);
    assert.equal(await stockOf("var_vidrio9d_ip13"), before);
    assert.equal((await send("3119990002")).status, 201); // otro WhatsApp sí puede
    await limited.close();
  });

  test("tope de pedidos por IP en 24 h; otra IP sigue comprando", async () => {
    const limited = await makeApp((c) => ({
      ...c,
      orderLimits: { pendingPerWhatsapp: 0, perIpPerDay: 2 },
      rateLimit: { ...c.rateLimit, allowList: [] },
    }));
    const send = (remoteAddress: string, whatsapp: string) =>
      call(limited, { method: "POST", url: "/v1/checkout", payload: order(whatsapp), remoteAddress });
    assert.equal((await send("10.9.0.1", "3119990003")).status, 201);
    assert.equal((await send("10.9.0.1", "3119990004")).status, 201);
    assert.equal((await send("10.9.0.1", "3119990005")).status, 409);
    assert.equal((await send("10.9.0.2", "3119990005")).status, 201);
    await limited.close();
  });
});
