/** API-11: pagos en línea con Wompi (link firmado, eventos, verificación, reintento y vencimiento). */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { CheckoutResponse, OrderTracking, StoreInfo } from "@tienda-celu/contracts";
import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import type { Config } from "../src/config.ts";
import { expireUnpaidOrders, setWompiFetch } from "../src/modules/payments/service.ts";
import { integritySignature, verifyEventChecksum } from "../src/modules/payments/wompi.ts";
import { call, closeAll, makeApp, resetDb, validCheckout } from "./helpers.ts";

const WOMPI = {
  publicKey: "pub_test_tiendacelu123",
  privateKey: "prv_test_tiendacelu456",
  integritySecret: "test_integrity_secreto",
  eventsSecret: "test_events_secreto",
  sandbox: true,
  apiBase: "https://sandbox.wompi.co/v1",
  orderTtlMinutes: 60,
};
const withWompi = (c: Config): Config => ({ ...c, wompi: WOMPI, publicWebUrl: "https://tiendacelu.test" });

let app: FastifyInstance;
let plain: FastifyInstance;
let db: PrismaClient;

before(async () => {
  db = await resetDb();
  app = await makeApp(withWompi);
  plain = await makeApp();
});
after(() => closeAll(app, plain));

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Evento como lo envía Wompi, firmado con el secreto de eventos. */
function wompiEvent(tx: { id: string; reference: string; status: string; amount_in_cents: number; payment_method_type?: string }, opts: { env?: string; secret?: string } = {}) {
  const timestamp = Math.floor(Date.now() / 1000);
  const properties = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];
  const checksum = sha(`${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${opts.secret ?? WOMPI.eventsSecret}`).toUpperCase();
  return {
    event: "transaction.updated",
    data: { transaction: { currency: "COP", customer_email: "laura@example.com", payment_method_type: "NEQUI", ...tx } },
    environment: opts.env ?? "test",
    signature: { properties, checksum },
    timestamp,
    sent_at: new Date().toISOString(),
  };
}
/** Envía el evento; la API de Wompi (simulada) confirma la misma transacción, salvo que se le pase otra. */
const sendEvent = (payload: { data: { transaction: object } }, wompiSays: object = payload.data.transaction) => {
  setWompiFetch(async () => new Response(JSON.stringify({ data: wompiSays }), { status: 200, headers: { "content-type": "application/json" } }));
  return call(app, { method: "POST", url: "/v1/payments/wompi/events", payload });
};
const stockOf = async (id: string) => (await db.variant.findUniqueOrThrow({ where: { id } })).stock;
const track = async (code: string) => OrderTracking.parse((await call(app, `/v1/orders/track/${code}`)).body);

async function wompiOrder(variantId = "var_carg25w", whatsapp = "3001234567") {
  const res = await call(app, {
    method: "POST",
    url: "/v1/checkout",
    payload: { ...validCheckout([{ variantId, quantity: 1 }], "wompi"), customer: { name: "Laura Gómez", whatsapp, email: "laura@example.com" } },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return CheckoutResponse.parse(res.body);
}

describe("firmas de Wompi", () => {
  test("firma de integridad: ejemplo oficial de la documentación", () => {
    assert.equal(
      integritySignature({ reference: "sk8-438k4-xmxm392-sn2m", amountInCents: 2490000, integritySecret: "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6" }),
      "37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5",
    );
  });

  test("checksum de eventos: válido en mayúsculas, inválido si cambian datos o secreto", () => {
    const ev = wompiEvent({ id: "1234-1610641025-49201", reference: "X", status: "APPROVED", amount_in_cents: 4490000 });
    assert.equal(verifyEventChecksum(ev, WOMPI.eventsSecret), true);
    assert.equal(verifyEventChecksum(ev, "otro_secreto"), false);
    const tampered = structuredClone(ev);
    tampered.data.transaction.amount_in_cents = 100;
    assert.equal(verifyEventChecksum(tampered, WOMPI.eventsSecret), false);
  });
});

describe("pago en línea con Wompi (API-11)", () => {
  test("sin llaves Wompi no aparece; con llaves aparece en GET /v1/store", async () => {
    assert.deepEqual(StoreInfo.parse((await call(plain, "/v1/store")).body).paymentMethods, ["contraentrega", "transferencia"]);
    assert.deepEqual(StoreInfo.parse((await call(app, "/v1/store")).body).paymentMethods, ["contraentrega", "transferencia", "wompi"]);
    const res = await call(plain, { method: "POST", url: "/v1/checkout", payload: validCheckout([{ variantId: "var_carg25w", quantity: 1 }], "wompi") });
    assert.equal(res.status, 400);
  });

  test("checkout: reserva stock y devuelve el link firmado del Web Checkout", async () => {
    const before = await stockOf("var_carg25w");
    const { order, payment } = await wompiOrder();
    assert.equal(await stockOf("var_carg25w"), before - 1);
    assert.equal(order.status, "pendiente");
    assert.equal(order.payment?.status, "PENDING");
    assert.equal(payment.method, "wompi");
    if (payment.method !== "wompi") return;
    const url = new URL(payment.redirectUrl);
    assert.equal(url.origin + url.pathname, "https://checkout.wompi.co/p/");
    const p = url.searchParams;
    assert.equal(p.get("public-key"), WOMPI.publicKey);
    assert.equal(p.get("currency"), "COP");
    assert.equal(p.get("amount-in-cents"), String(order.totalCop * 100));
    assert.equal(p.get("reference"), `${order.code}-1`);
    assert.equal(p.get("redirect-url"), `https://tiendacelu.test/pedido/${order.code}`);
    assert.equal(p.get("customer-data:phone-number"), "3001234567");
    assert.equal(p.get("shipping-address:city"), "Medellín");
    const exp = p.get("expiration-time")!;
    assert.equal(new Date(exp).getTime() - new Date(order.createdAt).getTime(), 60 * 60_000);
    assert.equal(
      p.get("signature:integrity"),
      sha(`${order.code}-1${order.totalCop * 100}COP${exp}${WOMPI.integritySecret}`),
    );
    assert.doesNotMatch(payment.redirectUrl, /integrity_secreto|events_secreto|prv_test/); // los secretos nunca salen
  });

  test("evento APPROVED firmado → pedido pagado; repetido no duplica nada", async () => {
    const { order } = await wompiOrder();
    const ev = wompiEvent({ id: "15113-1700000000-11111", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: order.totalCop * 100 });
    assert.equal((await sendEvent(ev)).status, 200);
    const t = await track(order.code);
    assert.equal(t.status, "pagado");
    assert.equal(t.payment?.status, "APPROVED");
    assert.equal(t.payment?.methodType, "NEQUI");
    assert.match(t.statusHistory.at(-1)!.note!, /Pago aprobado con Nequi/);
    assert.equal((await sendEvent(ev)).status, 200); // Wompi reintenta
    assert.equal((await track(order.code)).statusHistory.length, t.statusHistory.length);
  });

  test("firma inválida → 401 y el pedido no cambia; evento de otro ambiente se ignora", async () => {
    const { order } = await wompiOrder();
    const forged = wompiEvent({ id: "999-1", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: order.totalCop * 100 }, { secret: "adivinado" });
    assert.equal((await sendEvent(forged)).status, 401);
    const prod = wompiEvent({ id: "999-2", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: order.totalCop * 100 }, { env: "prod" });
    assert.equal((await sendEvent(prod)).status, 200);
    assert.equal((await track(order.code)).status, "pendiente");
    // Monto distinto al del pedido: no se marca pagado.
    const wrongAmount = wompiEvent({ id: "999-3", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: 100 });
    assert.equal((await sendEvent(wrongAmount)).status, 200);
    const t = await track(order.code);
    assert.equal(t.status, "pendiente");
    assert.match(t.statusHistory.at(-1)!.note!, /distinto al total/);
  });

  test("se aplica lo que dice la API de Wompi, no el evento; si Wompi no responde → 500 (reintenta)", async () => {
    const { order } = await wompiOrder();
    const tx = { id: "444-1", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: order.totalCop * 100 };
    // El evento dice APPROVED pero Wompi dice DECLINED: no se marca pagado.
    assert.equal((await sendEvent(wompiEvent(tx), { ...tx, status: "DECLINED", currency: "COP" })).status, 200);
    assert.equal((await track(order.code)).status, "pendiente");
    // Wompi no conoce la transacción: se ignora.
    setWompiFetch(async () => new Response("{}", { status: 404 }));
    assert.equal((await call(app, { method: "POST", url: "/v1/payments/wompi/events", payload: wompiEvent(tx) })).status, 200);
    assert.equal((await track(order.code)).status, "pendiente");
    setWompiFetch(async () => {
      throw new Error("sin conexión");
    });
    assert.equal((await call(app, { method: "POST", url: "/v1/payments/wompi/events", payload: wompiEvent(tx) })).status, 500);
    assert.equal((await track(order.code)).status, "pendiente");
  });

  test("pago rechazado → sigue pendiente; reintento con nuevo link (solo el dueño)", async () => {
    const { order } = await wompiOrder("var_vidrio9d_ip13", "3109998877");
    await sendEvent(wompiEvent({ id: "777-1", reference: `${order.code}-1`, status: "DECLINED", amount_in_cents: order.totalCop * 100, payment_method_type: "CARD" }));
    const t = await track(order.code);
    assert.equal(t.status, "pendiente");
    assert.equal(t.payment?.status, "DECLINED");
    assert.match(t.statusHistory.at(-1)!.note!, /rechazado\)\. Puedes intentarlo de nuevo/);

    const retry = (whatsapp: string) => call(app, { method: "POST", url: `/v1/orders/${order.code}/payment`, payload: { whatsapp } });
    assert.equal((await retry("3001112233")).status, 403);
    const ok = await retry("310 999 8877");
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const url = new URL(ok.body.payment.redirectUrl);
    assert.equal(url.searchParams.get("reference"), `${order.code}-2`);
    assert.equal((await track(order.code)).payment?.status, "PENDING");

    await sendEvent(wompiEvent({ id: "777-2", reference: `${order.code}-2`, status: "APPROVED", amount_in_cents: order.totalCop * 100 }));
    assert.equal((await track(order.code)).status, "pagado");
    assert.equal((await retry("3109998877")).status, 409); // ya pagado
  });

  test("verificar al volver de Wompi consulta la transacción en el servidor", async () => {
    const { order } = await wompiOrder();
    let calledUrl = "";
    let auth = "";
    setWompiFetch(async (input, init) => {
      calledUrl = String(input);
      auth = String((init?.headers as Record<string, string>).authorization);
      return new Response(
        JSON.stringify({ data: { id: "888-1", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: order.totalCop * 100, currency: "COP", payment_method_type: "PSE" } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const res = await call(app, { method: "POST", url: "/v1/payments/wompi/verify", payload: { transactionId: "888-1" } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(calledUrl, "https://sandbox.wompi.co/v1/transactions/888-1");
    assert.equal(auth, `Bearer ${WOMPI.privateKey}`);
    assert.equal(res.body.status, "pagado");
    assert.equal(res.body.payment.methodType, "PSE");
    assert.doesNotMatch(JSON.stringify(res.body), /Laura|3001234567/); // rastreo público

    // Si Wompi no responde, se devuelve el estado que ya conocemos.
    setWompiFetch(async () => {
      throw new Error("sin conexión");
    });
    assert.equal((await call(app, { method: "POST", url: "/v1/payments/wompi/verify", payload: { transactionId: "888-1" } })).status, 200);
    assert.equal((await call(app, { method: "POST", url: "/v1/payments/wompi/verify", payload: { transactionId: "no-existe" } })).status, 500);
    setWompiFetch(async () => new Response("{}", { status: 404 }));
    assert.equal((await call(app, { method: "POST", url: "/v1/payments/wompi/verify", payload: { transactionId: "no-existe" } })).status, 404);
  });

  test("vencimiento: sin pago a tiempo se cancela y libera el stock; un pago tardío queda anotado", async () => {
    const before = await stockOf("var_vidrio_priv_ip13");
    const { order } = await wompiOrder("var_vidrio_priv_ip13");
    assert.equal(await stockOf("var_vidrio_priv_ip13"), before - 1);
    // Aún dentro del plazo: no se toca.
    const config = withWompi((await import("../src/config.ts")).loadConfig());
    assert.deepEqual(await expireUnpaidOrders(db, config), []);
    // Simula que pasaron 2 horas.
    await db.order.update({ where: { code: order.code }, data: { createdAt: new Date(Date.now() - 2 * 3_600_000) } });
    const expired = await expireUnpaidOrders(db, config);
    assert.ok(expired.includes(order.code));
    const t = await track(order.code);
    assert.equal(t.status, "cancelado");
    assert.match(t.statusHistory.at(-1)!.note!, /No recibimos el pago a tiempo/);
    assert.equal(await stockOf("var_vidrio_priv_ip13"), before);

    await sendEvent(wompiEvent({ id: "555-1", reference: `${order.code}-1`, status: "APPROVED", amount_in_cents: order.totalCop * 100 }));
    const late = await track(order.code);
    assert.equal(late.status, "cancelado");
    assert.match(late.statusHistory.at(-1)!.note!, /después de cancelar el pedido/);
  });
});
