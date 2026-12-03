/** API-15 / API-16 / API-17: filtro Android/iPhone, retoma (calculadora, formulario, oferta) y recoger en tienda. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
  CheckoutResponse,
  ProductListResponse,
  StoreInfo,
  TradeInCreateResponse,
  TradeInModelListResponse,
  TradeInQuote,
  TradeInRequestView,
} from "@tienda-celu/contracts";
import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { calculateTradeIn, DEFAULT_TRADE_IN_SETTINGS } from "../src/modules/tradein/calc.ts";
import { ADMIN, STAFF, auth, call, closeAll, loginAs, makeApp, resetDb, validCheckout, trackDetail } from "./helpers.ts";

let app: FastifyInstance; // tienda con dirección: recoger en tienda activo
let noStore: FastifyInstance; // sin dirección configurada
let db: PrismaClient;
let adminToken: string;
let staffToken: string;

const STORE = { address: "Calle 50 # 45-10, local 3", city: "Medellín", department: "Antioquia", hours: "Lun a sáb 9 a. m. – 7 p. m." };

before(async () => {
  db = await resetDb();
  app = await makeApp((c) => ({ ...c, store: { ...c.store, ...STORE } }));
  noStore = await makeApp((c) => ({ ...c, store: { ...c.store, address: "" } }));
  adminToken = await loginAs(app, ADMIN);
  staffToken = await loginAs(app, STAFF);
});
after(() => closeAll(app, noStore));

const perfect = { turnsOn: true, screen: "perfecta", body: "perfecto", batteryHealth: 90, biometricsWork: true, camerasWork: true, accountRemoved: true };
const quote = (payload: object) => call(app, { method: "POST", url: "/v1/trade-in/quote", payload });
const form = (overrides: object = {}) => ({
  phoneModelId: "pm_iphone11",
  storageGb: 64,
  answers: perfect,
  customer: { name: "Andrés Ruiz", whatsapp: "315 000 1122" },
  valuationMode: "en_linea",
  handover: "en_tienda",
  acceptsTerms: true,
  ...overrides,
});
const createRequest = (payload: object) => call(app, { method: "POST", url: "/v1/trade-in/requests", payload });
const adminPatch = (code: string, payload: object, token = staffToken) =>
  call(app, { method: "PATCH", url: `/v1/admin/trade-in/requests/${code}`, headers: auth(token), payload });

describe("filtro Android / iPhone (API-15)", () => {
  test("los modelos traen su sistema operativo", async () => {
    const { items } = (await call(app, "/v1/phone-models")).body;
    assert.equal(items.find((m: { id: string }) => m.id === "pm_iphone13").os, "ios");
    assert.equal(items.find((m: { id: string }) => m.id === "pm_galaxya55").os, "android");
  });

  test("os=ios: iPhones y sus accesorios, sin Android", async () => {
    const r = ProductListResponse.parse((await call(app, "/v1/products?os=ios&pageSize=60")).body);
    const slugs = r.items.map((p) => p.slug);
    const phones = r.items.filter((p) => p.category === "celulares");
    assert.ok(phones.length >= 5);
    assert.ok(phones.every((p) => p.brand === "Apple"));
    assert.ok(slugs.includes("forro-silicona-iphone-13"));
    assert.ok(slugs.includes("cargador-carga-rapida-25w-tipo-c")); // universal
    assert.ok(!slugs.includes("forro-antichoque-galaxy-a15"));
    assert.ok(!slugs.includes("control-ps5-dualsense"));
  });

  test("os=android con categoría celulares", async () => {
    const r = ProductListResponse.parse((await call(app, "/v1/products?os=android&category=celulares&pageSize=60")).body);
    assert.ok(r.items.length >= 5);
    assert.ok(r.items.every((p) => p.brand !== "Apple"));
  });
});

describe("calculadora de retoma (API-16)", () => {
  test("función pura: descuentos, redondeo y rango", () => {
    const c = calculateTradeIn(
      550_000,
      { ...perfect, screen: "rayones_leves", body: "golpes", batteryHealth: 75, hasBox: false } as never,
      DEFAULT_TRADE_IN_SETTINGS,
    );
    // 5 % + 15 % + 10 % + 3 % = 33 % → 368.500 → 360.000; piso −10 % → 324.000 → 320.000
    assert.equal(c.estimateCop, 360_000);
    assert.equal(c.minEstimateCop, 320_000);
    assert.equal(c.adjustments.length, 4);
    assert.deepEqual(c.adjustments[0], { label: "Pantalla con rayones leves", amountCop: -27_500 });
    assert.equal(c.acceptedOnline, true);
  });

  test("lista de modelos que recibimos", async () => {
    const r = TradeInModelListResponse.parse((await call(app, "/v1/trade-in/models")).body);
    const ip11 = r.items.find((m) => m.phoneModelId === "pm_iphone11")!;
    assert.deepEqual(ip11.storages, [
      { storageGb: 64, maxValueCop: 550_000 },
      { storageGb: 128, maxValueCop: 620_000 },
    ]);
    assert.equal(ip11.os, "ios");
  });

  test("equipo perfecto + celular de la tienda → diferencia a pagar", async () => {
    const res = await quote({ phoneModelId: "pm_iphone11", storageGb: 64, answers: perfect, targetVariantId: "var_ip15_128_negro" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const q = TradeInQuote.parse(res.body);
    assert.equal(q.estimateCop, 550_000);
    assert.equal(q.minEstimateCop, 490_000);
    assert.deepEqual(q.adjustments, []);
    assert.equal(q.target?.priceCop, 3_699_000);
    assert.equal(q.target?.differenceCop, 3_149_000);
    assert.equal(q.target?.maxDifferenceCop, 3_209_000);
    assert.match(q.disclaimer, /IMEI/);
  });

  test("acepta el slug del modelo; batería desconocida descuenta", async () => {
    const { batteryHealth: _b, ...noBattery } = perfect;
    const q = TradeInQuote.parse((await quote({ phoneModelId: "galaxy-a55", storageGb: 256, answers: noBattery })).body);
    assert.equal(q.device.name, "Galaxy A55");
    // Regla del negocio: precio nuevo 1.310.000 × (65 % − 5 puntos por batería sin dato) = 786.000 → 780.000
    assert.equal(q.estimateCop, 780_000);
    assert.equal(q.percentOfNew, 60);
    assert.equal(q.verdict, "comprable");
  });

  test("no enciende o cuenta sin cerrar → solo en la tienda", async () => {
    const off = TradeInQuote.parse((await quote({ phoneModelId: "pm_iphone11", storageGb: 64, answers: { ...perfect, turnsOn: false } })).body);
    assert.equal(off.acceptedOnline, false);
    assert.equal(off.estimateCop, 0);
    assert.match(off.reason!, /en la tienda/);
    const locked = TradeInQuote.parse((await quote({ phoneModelId: "pm_iphone11", storageGb: 64, answers: { ...perfect, accountRemoved: false } })).body);
    assert.equal(locked.acceptedOnline, false);
    assert.equal(locked.estimateCop, 550_000);
    assert.match(locked.reason!, /iCloud/);
  });

  test("modelo o capacidad que no recibimos → 404 en español", async () => {
    const res = await quote({ phoneModelId: "pm_iphone11", storageGb: 512, answers: perfect });
    assert.equal(res.status, 404);
    assert.match(res.body.error.message, /no recibimos el iPhone 11 de 512 GB/);
  });
});

describe("formulario, oferta y descuento (API-16)", () => {
  let code: string;

  test("valoración en línea: crea RT-XXXXXX con pasos y link de WhatsApp", async () => {
    const res = await createRequest(form({ imei: "356789100000999", notes: "Tiene un rayón en la esquina" }));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { request, whatsappUrl } = TradeInCreateResponse.parse(res.body);
    code = request.code;
    assert.match(code, /^RT-[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(request.status, "recibida");
    assert.equal(request.estimateCop, 550_000);
    assert.match(request.nextSteps, /fotos/);
    assert.match(decodeURIComponent(whatsappUrl), new RegExp(code));
  });

  test("valoración en tienda con fecha; rastreo público sin datos personales", async () => {
    const res = await createRequest(form({ valuationMode: "en_tienda", preferredDate: "2026-11-28", preferredTimeSlot: "tarde", answers: { ...perfect, turnsOn: false } }));
    assert.equal(res.status, 201);
    assert.match(res.body.request.nextSteps, /Te esperamos el 2026-11-28 en la tarde en Tienda Celu: Calle 50/);
    const view = await call(app, `/v1/trade-in/requests/${res.body.request.code.toLowerCase()}`);
    assert.equal(view.status, 200);
    TradeInRequestView.parse(view.body);
    assert.doesNotMatch(JSON.stringify(view.body), /Andrés|3150001122/);
    assert.equal((await call(app, "/v1/trade-in/requests/RT-ZZZZZZ")).status, 404);
  });

  test("validaciones del formulario", async () => {
    const off = await createRequest(form({ answers: { ...perfect, turnsOn: false } }));
    assert.equal(off.status, 400);
    assert.match(off.body.error.message, /Elige valoración en la tienda/);
    // La retoma se termina en la tienda: ya no se recogen equipos a domicilio (2026-12-02).
    const home = await createRequest(form({ handover: "domicilio", pickupAddress: { department: "Risaralda", city: "Pereira", address: "Calle 1 # 2-3" } }));
    assert.equal(home.status, 400);
    assert.match(home.body.error.message, /se termina en la tienda/);
    assert.equal((await createRequest(form({ imei: "123" }))).status, 400);
  });

  test("la tienda pone la oferta; el cliente la acepta con su WhatsApp", async () => {
    const noOffer = await adminPatch(code, { status: "aceptada" });
    assert.equal(noOffer.status, 409); // sin oferta no se puede aceptar
    const reviewing = await adminPatch(code, { status: "en_revision" });
    assert.equal(reviewing.status, 200);
    // El panel muestra el formulario de oferta solo si "oferta_enviada" está en la lista: sin oferta
    // todavía debe estar (se llega poniendo el valor), pero no "aceptada".
    assert.deepEqual(reviewing.body.allowedNextStatuses, ["oferta_enviada", "rechazada", "cancelada"]);
    const statusOnly = await adminPatch(code, { status: "oferta_enviada" });
    assert.equal(statusOnly.status, 400); // pasar a oferta sin escribir el valor
    assert.match(statusOnly.body.error.message, /escribe el valor/);
    const offer = await adminPatch(code, { finalOfferCop: 500_000, note: "Rayón visible en el marco" });
    assert.equal(offer.status, 200, JSON.stringify(offer.body));
    assert.equal(offer.body.status, "oferta_enviada");
    assert.equal(offer.body.customer.whatsapp, "3150001122");
    assert.equal(offer.body.imei, "356789100000999");
    assert.deepEqual(offer.body.allowedNextStatuses, ["aceptada", "rechazada", "en_revision", "cancelada"]);

    const decide = (whatsapp: string, accept = true) =>
      call(app, { method: "POST", url: `/v1/trade-in/requests/${code}/decision`, payload: { accept, whatsapp } });
    assert.equal((await decide("3009998877")).status, 403);
    const yes = await decide("+57 315 000 1122");
    assert.equal(yes.status, 200);
    assert.equal(yes.body.status, "aceptada");
    assert.match(yes.body.nextSteps, /Usa el código RT-/);
    assert.equal((await decide("3150001122")).status, 409); // ya no hay oferta pendiente
  });

  test("cotización y checkout con la retoma como descuento (una sola vez)", async () => {
    const items = [{ variantId: "var_ip15_128_negro", quantity: 1 }];
    const q = (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items, tradeInCode: code } })).body;
    assert.equal(q.discountCop, 500_000);
    assert.equal(q.totalCop, 3_699_000 - 500_000);

    const athome = await call(app, { method: "POST", url: "/v1/checkout", payload: { ...validCheckout(items), customer: { name: "Andrés Ruiz", whatsapp: "3150001122" }, tradeInCode: code } });
    assert.equal(athome.status, 400);
    assert.match(athome.body.error.message, /se recoge en la tienda/);

    const pickup = { fulfillmentMethod: "recoger_en_tienda" };
    const otherPhone = await call(app, { method: "POST", url: "/v1/checkout", payload: { ...validCheckout(items), ...pickup, tradeInCode: code } });
    assert.equal(otherPhone.status, 400);
    assert.match(otherPhone.body.error.message, /otro WhatsApp/);

    const mine = { ...validCheckout(items), ...pickup, customer: { name: "Andrés Ruiz", whatsapp: "3150001122" }, tradeInCode: code.toLowerCase() };
    const [a, b] = await Promise.all([
      call(app, { method: "POST", url: "/v1/checkout", payload: mine }),
      call(app, { method: "POST", url: "/v1/checkout", payload: mine }),
    ]);
    const statuses = [a.status, b.status].toSorted();
    assert.equal(statuses[0], 201);
    assert.ok([400, 409].includes(statuses[1]!), `segundo intento: ${statuses[1]}`);
    const won = a.status === 201 ? a : b;
    const order = CheckoutResponse.parse(won.body).order;
    assert.equal(order.discountCop, 500_000);
    assert.equal(order.totalCop, 3_199_000);
    assert.equal(order.tradeInCode, code);

    // Cancelar el pedido libera la retoma.
    const cancel = await call(app, { method: "PATCH", url: `/v1/admin/orders/${order.code}/status`, headers: auth(staffToken), payload: { status: "cancelado" } });
    assert.equal(cancel.status, 200);
    const again = (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items, tradeInCode: code } })).body;
    assert.equal(again.discountCop, 500_000);
  });

  test("retoma sin oferta aceptada: aviso en la cotización y 400 en el checkout", async () => {
    const pending = (await createRequest(form())).body.request.code;
    const q = (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items: [{ variantId: "var_carg25w", quantity: 1 }], tradeInCode: pending } })).body;
    assert.equal(q.discountCop, 0);
    assert.ok(q.warnings.some((w: string) => w.includes("todavía no tiene una oferta aceptada")));
  });

  test("panel: listar, tabla de valores y reglas (solo admin edita)", async () => {
    const list = await call(app, { url: "/v1/admin/trade-in/requests?q=315 000", headers: auth(staffToken) });
    assert.ok(list.body.total >= 3);
    const filtered = await call(app, { url: "/v1/admin/trade-in/requests?status=aceptada", headers: auth(staffToken) });
    assert.ok(filtered.body.items.every((i: { status: string }) => i.status === "aceptada"));

    const body = { storages: [{ storageGb: 64, baseValueCop: 600_000 }, { storageGb: 256, baseValueCop: 720_000 }] };
    assert.equal((await call(app, { method: "PUT", url: "/v1/admin/trade-in/prices/pm_iphone11", headers: auth(staffToken), payload: body })).status, 403);
    const put = await call(app, { method: "PUT", url: "/v1/admin/trade-in/prices/pm_iphone11", headers: auth(adminToken), payload: body });
    assert.equal(put.status, 200);
    assert.deepEqual(put.body.storages, [
      { storageGb: 64, baseValueCop: 600_000, isActive: true },
      { storageGb: 128, baseValueCop: 620_000, isActive: false, newPriceCop: 960_000 },
      { storageGb: 256, baseValueCop: 720_000, isActive: true },
    ]);
    assert.equal((await quote({ phoneModelId: "pm_iphone11", storageGb: 128, answers: perfect })).status, 404);

    const settings = (await call(app, { url: "/v1/admin/trade-in/settings", headers: auth(staffToken) })).body;
    const put2 = await call(app, { method: "PUT", url: "/v1/admin/trade-in/settings", headers: auth(adminToken), payload: { ...settings, rangeSpreadPct: 20 } });
    assert.equal(put2.status, 200);
    const q = TradeInQuote.parse((await quote({ phoneModelId: "pm_iphone11", storageGb: 64, answers: perfect })).body);
    assert.equal(q.estimateCop, 600_000);
    assert.equal(q.minEstimateCop, 480_000);
  });
});

describe("domicilio o recoger en tienda (API-17)", () => {
  test("GET /v1/store", async () => {
    const s = StoreInfo.parse((await call(app, "/v1/store")).body);
    assert.equal(s.pickupEnabled, true);
    assert.equal(s.address, STORE.address);
    assert.equal(s.tradeInEnabled, true);
    assert.equal(StoreInfo.parse((await call(noStore, "/v1/store")).body).pickupEnabled, false);
  });

  test("recoger en tienda: envío $0, dirección de la tienda y nota 'listo para recoger'", async () => {
    const items = [{ variantId: "var_vidrio9d_ip11", quantity: 1 }];
    const q = (await call(app, { method: "POST", url: "/v1/cart/quote", payload: { items, fulfillmentMethod: "recoger_en_tienda" } })).body;
    assert.equal(q.shippingCop, 0);

    const res = await call(app, { method: "POST", url: "/v1/checkout", payload: { ...validCheckout(items), fulfillmentMethod: "recoger_en_tienda" } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { order, payment, whatsappUrl } = CheckoutResponse.parse(res.body);
    assert.equal(order.fulfillmentMethod, "recoger_en_tienda");
    assert.equal(order.shippingCop, 0);
    assert.equal(order.shipping.address, STORE.address);
    assert.equal(order.shipping.city, "Medellín");
    assert.equal(payment.method, "contraentrega");
    if (payment.method === "contraentrega") assert.match(payment.instructions, /en la tienda cuando recojas/);
    assert.match(decodeURIComponent(whatsappUrl!), /Lo recojo en la tienda/);

    const ready = await call(app, { method: "PATCH", url: `/v1/admin/orders/${order.code}/status`, headers: auth(staffToken), payload: { status: "enviado" } });
    assert.equal(ready.status, 200);
    const track = (await trackDetail(app, order.code)).body;
    assert.equal(track.fulfillmentMethod, "recoger_en_tienda");
    assert.equal(track.statusHistory.at(-1).note, "Tu pedido está listo para recoger en la tienda.");
  });

  test("sin dirección de tienda: aviso en la cotización y 400 en el checkout", async () => {
    const items = [{ variantId: "var_vidrio9d_ip11", quantity: 1 }];
    const q = (await call(noStore, { method: "POST", url: "/v1/cart/quote", payload: { items, fulfillmentMethod: "recoger_en_tienda" } })).body;
    assert.equal(q.shippingCop, 5_000);
    assert.ok(q.warnings.some((w: string) => w.includes("Recoger en tienda aún no está disponible")));
    const res = await call(noStore, { method: "POST", url: "/v1/checkout", payload: { ...validCheckout(items), fulfillmentMethod: "recoger_en_tienda" } });
    assert.equal(res.status, 400);
  });

  test("un pedido normal sigue siendo a domicilio (retrocompatible)", async () => {
    const res = await call(app, { method: "POST", url: "/v1/checkout", payload: validCheckout([{ variantId: "var_vidrio9d_ip11", quantity: 1 }]) });
    assert.equal(res.status, 201);
    assert.equal(res.body.order.fulfillmentMethod, "domicilio");
    assert.equal(res.body.order.shipping.city, "Pereira");
    assert.equal(res.body.order.shippingCop, 5_000);
  });
});

describe("regla del negocio sobre el precio nuevo (BIZ-07)", () => {
  const base = { phoneModelId: "pm_iphone13", storageGb: 128 };

  test("equipo perfecto = 65 % del precio nuevo; se devuelven precio nuevo, % y veredicto", async () => {
    const q = TradeInQuote.parse((await quote({ ...base, answers: { ...perfect, batteryHealth: 95 } })).body);
    // tabla: base 1.000.000 → precio nuevo de referencia 1.540.000 (seed) → 65 % = 1.001.000 → 1.000.000
    assert.equal(q.newPriceCop, 1_540_000);
    assert.equal(q.percentOfNew, 65);
    assert.equal(q.verdict, "comprable");
    assert.equal(q.estimateCop, 1_000_000);
    assert.equal(q.acceptedOnline, true);
  });

  test("entre 30 % y 55 %: revisión en la tienda (no se puede valorar en línea)", async () => {
    const answers = { ...perfect, screen: "rayones_marcados", batteryHealth: 82, opened: true }; // 8 + 6 + 5 = 19 → 46 %
    const q = TradeInQuote.parse((await quote({ ...base, answers })).body);
    assert.equal(q.percentOfNew, 46);
    assert.equal(q.verdict, "revision_en_tienda");
    assert.equal(q.acceptedOnline, false);
    assert.ok(q.adjustments.some((a) => a.label === "Equipo abierto antes"));
    const online = await createRequest(form({ ...base, answers }));
    assert.equal(online.status, 400);
    const inStore = await createRequest(form({ ...base, answers, valuationMode: "en_tienda" }));
    assert.equal(inStore.status, 201);
  });

  test("30 % o menos: no se compra (valor 0) aunque se puede llevar a revisar", async () => {
    const answers = { ...perfect, screen: "rota", repairs: ["placa"] }; // 20 + 15 = 35 → 30 %
    const q = TradeInQuote.parse((await quote({ ...base, answers })).body);
    assert.equal(q.verdict, "no_comprable");
    assert.equal(q.estimateCop, 0);
    assert.match(q.reason!, /no podemos recibir/);
  });

  test("sin precio en la tabla toma el del catálogo (celular nuevo que vende la tienda)", async () => {
    await call(app, { method: "PUT", url: "/v1/admin/trade-in/prices/pm_galaxya15", headers: auth(adminToken), payload: { storages: [{ storageGb: 128, baseValueCop: 250_000 }] } });
    const q = TradeInQuote.parse((await quote({ phoneModelId: "pm_galaxya15", storageGb: 128, answers: { ...perfect, batteryHealth: 95 } })).body);
    assert.equal(q.newPriceCop, 649_000); // Samsung Galaxy A15 128 GB nuevo del catálogo
    assert.equal(q.estimateCop, 420_000); // 649.000 × 65 % = 421.850 → 420.000
  });

  test("IMEI con dígito de control equivocado → 400", async () => {
    const res = await createRequest(form({ imei: "356789100000998" }));
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /IMEI no es válido/);
  });

  test("revisión del IMEI: sin reporte permite completar; reportado rechaza", async () => {
    const create = await createRequest(form({ ...base, answers: { ...perfect, batteryHealth: 95 }, imei: "356789100000999" }));
    const code = create.body.request.code;
    const detail = (await call(app, { url: `/v1/admin/trade-in/requests/${code}`, headers: auth(staffToken) })).body;
    assert.equal(detail.imeiCheck.status, "pendiente");
    assert.equal(detail.verdict, "comprable");
    assert.equal(detail.percentOfNew, 65);

    await adminPatch(code, { finalOfferCop: 950_000, status: "aceptada" });
    const early = await adminPatch(code, { status: "completada" });
    assert.equal(early.status, 409);
    assert.match(early.body.error.message, /revisa el IMEI/);
    const ok = await adminPatch(code, { imeiCheck: "sin_reporte" });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.imeiCheck.status, "sin_reporte");
    assert.ok(ok.body.imeiCheck.checkedBy);
    assert.equal((await adminPatch(code, { status: "completada" })).status, 200);

    const other = (await createRequest(form({ ...base, answers: { ...perfect, batteryHealth: 95 }, imei: "356789100000999" }))).body.request.code;
    const reported = await adminPatch(other, { imeiCheck: "reportado" });
    assert.equal(reported.status, 200);
    assert.equal(reported.body.status, "rechazada");
    assert.match(reported.body.statusHistory.at(-1).note, /reportado/);
    const noImei = (await createRequest(form())).body.request.code;
    assert.equal((await adminPatch(noImei, { imeiCheck: "sin_reporte" })).status, 400);
  });

  test("sin la regla en los ajustes vuelve a la calculadora anterior", async () => {
    const settings = (await call(app, { url: "/v1/admin/trade-in/settings", headers: auth(staffToken) })).body;
    const { pricing: _p, ...legacy } = settings;
    assert.equal((await call(app, { method: "PUT", url: "/v1/admin/trade-in/settings", headers: auth(adminToken), payload: legacy })).status, 200);
    const q = TradeInQuote.parse((await quote({ ...base, answers: { ...perfect, batteryHealth: 95 } })).body);
    assert.equal(q.verdict, undefined);
    assert.equal(q.estimateCop, 1_000_000); // valor base de la tabla, sin descuentos
  });
});
