/** API-07 / API-08 / API-09: login con bloqueo, CRUD, inventario y estados de pedidos. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { AdminOrder, AdminProduct, InventoryResponse, OrderTracking } from "@tienda-celu/contracts";
import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { ADMIN, STAFF, auth, call, closeAll, loginAs, makeApp, resetDb, validCheckout } from "./helpers.ts";

let app: FastifyInstance;
let db: PrismaClient;
let adminToken: string;
let staffToken: string;

before(async () => {
  db = await resetDb();
  app = await makeApp();
  adminToken = await loginAs(app, ADMIN);
  staffToken = await loginAs(app, STAFF);
});
after(() => closeAll(app));

const as = (token: string, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
  call(app, { method, url, headers: auth(token), ...(payload ? { payload } : {}) });

describe("autenticación (API-07)", () => {
  test("login devuelve token y /me el usuario; logout invalida la sesión", async () => {
    const login = await call(app, { method: "POST", url: "/v1/admin/auth/login", payload: { email: " ADMIN@test.co ", password: ADMIN.password } });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, "admin");
    assert.ok(login.body.token.length >= 40);
    const me = await as(login.body.token, "GET", "/v1/admin/auth/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.email, "admin@test.co");
    assert.equal(me.headers["cache-control"], "no-store");
    assert.equal((await as(login.body.token, "POST", "/v1/admin/auth/logout")).status, 200);
    assert.equal((await as(login.body.token, "GET", "/v1/admin/auth/me")).status, 401);
  });

  test("sin token o con token falso → 401", async () => {
    assert.equal((await call(app, "/v1/admin/orders")).status, 401);
    const res = await as("token-falso-token-falso-token-falso", "GET", "/v1/admin/orders");
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "UNAUTHORIZED");
  });

  test("correo inexistente y clave errada dan el mismo mensaje", async () => {
    const a = await call(app, { method: "POST", url: "/v1/admin/auth/login", payload: { email: "nadie@test.co", password: "x" } });
    const b = await call(app, { method: "POST", url: "/v1/admin/auth/login", payload: { email: STAFF.email, password: "mala" } });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error.message, b.body.error.message);
    // Un acierto reinicia el contador.
    await loginAs(app, STAFF);
    const u = await db.staffUser.findUniqueOrThrow({ where: { email: STAFF.email } });
    assert.equal(u.failedLoginCount, 0);
  });

  test("5 fallos desde una IP la bloquean para esa cuenta; el dueño entra desde otra IP (seguridad M2/B1)", async () => {
    await db.staffUser.create({
      data: { email: "bloqueo@test.co", name: "Bloqueo", role: "staff", passwordHash: (await db.staffUser.findUniqueOrThrow({ where: { email: STAFF.email } })).passwordHash },
    });
    const attempt = (password: string, remoteAddress = "10.8.0.1", email = "bloqueo@test.co") =>
      call(app, { method: "POST", url: "/v1/admin/auth/login", payload: { email, password }, remoteAddress });
    const unknown = await attempt("mala", "10.8.0.1", "nadie@test.co");
    for (let i = 1; i <= 5; i++) {
      const r = await attempt("mala");
      assert.equal(r.status, 401);
      assert.deepEqual(r.body, unknown.body); // sin intentos restantes ni pista de que el correo existe
    }
    const sameIp = await attempt(STAFF.password);
    assert.equal(sameIp.status, 401);
    assert.deepEqual(sameIp.body, unknown.body); // bloqueado con el mismo 401 genérico
    assert.equal((await attempt(STAFF.password, "10.8.0.2")).status, 200);

    // La cuenta entera solo se bloquea en la base (umbral alto); también responde el 401 genérico.
    await db.staffUser.update({ where: { email: "bloqueo@test.co" }, data: { lockedUntil: new Date(Date.now() + 60_000) } });
    const locked = await attempt(STAFF.password, "10.8.0.3");
    assert.equal(locked.status, 401);
    assert.deepEqual(locked.body, unknown.body);
    await db.staffUser.update({ where: { email: "bloqueo@test.co" }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    assert.equal((await attempt(STAFF.password, "10.8.0.3")).status, 200);
  });

  test("intentos fallidos fuera de la ventana de 15 min no se acumulan", async () => {
    const email = "ventana@test.co";
    await db.staffUser.create({
      data: { email, name: "V", role: "staff", passwordHash: "x", failedLoginCount: 4, firstFailedAt: new Date(Date.now() - 16 * 60_000) },
    });
    const r = await call(app, { method: "POST", url: "/v1/admin/auth/login", payload: { email, password: "mala" } });
    assert.equal(r.status, 401);
    assert.equal((await db.staffUser.findUniqueOrThrow({ where: { email } })).failedLoginCount, 1);
  });
});

describe("productos y variantes (API-08)", () => {
  const nuevoForro = {
    name: "Forro antichoque Galaxy A25",
    category: "forros",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_galaxya25"],
    images: [{ url: "https://res.cloudinary.com/demo/forro-a25.png" }],
    tags: ["antichoque"],
    variants: [
      { sku: "FOR-ACH-A25-NEG", label: "Negro", priceCop: 22_000, stock: 5, condition: { type: "nuevo" }, attributes: { color: "Negro" } },
    ],
  };
  let productId: string;

  test("staff no puede crear productos (403); admin sí (201) y aparece en la tienda", async () => {
    assert.equal((await as(staffToken, "POST", "/v1/admin/products", nuevoForro)).status, 403);
    const res = await as(adminToken, "POST", "/v1/admin/products", nuevoForro);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const p = AdminProduct.parse(res.body);
    productId = p.id;
    assert.equal(p.slug, "forro-antichoque-galaxy-a25");
    assert.equal(p.variants[0]!.stock, 5);
    assert.equal(p.isActive, true);

    // Público: detalle, búsqueda por sinónimo y filtro por modelo.
    assert.equal((await call(app, "/v1/products/forro-antichoque-galaxy-a25")).status, 200);
    const search = await call(app, "/v1/products?q=funda a25");
    assert.ok(search.body.items.some((i: { id: string }) => i.id === productId));
    const compat = await call(app, "/v1/products?phoneModelId=pm_galaxya25&category=forros");
    assert.deepEqual(compat.body.items.map((i: { id: string }) => i.id), [productId]);
    // Stock inicial en la bitácora.
    const movs = await as(adminToken, "GET", `/v1/admin/variants/${p.variants[0]!.id}/movements`);
    assert.equal(movs.body.items[0].reason, "ingreso");
  });

  test("SKU vacío (0.13.0): la API lo genera único, también al agregar variantes", async () => {
    const { skuBase } = await import("../src/modules/admin/products.ts");
    assert.equal(skuBase("Forro de silicona para control PS5", "Negro"), "FOR-SIL-CON-NEG");
    assert.equal(skuBase("iPhone 13 reacondicionado", "128 GB · Azul"), "IPH-13-REA-128-GB-AZU");

    const noSku = (label: string) => ({ label, priceCop: 25_000, stock: 2, condition: { type: "nuevo" } });
    const res = await as(adminToken, "POST", "/v1/admin/products", {
      ...nuevoForro,
      name: "Forro de silicona para control PS5",
      category: "forros",
      compatibleModelIds: [],
      variants: [noSku("Negro"), noSku("Negro")],
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const p = AdminProduct.parse(res.body);
    assert.deepEqual(p.variants.map((v) => v.sku), ["FOR-SIL-CON-NEG", "FOR-SIL-CON-NEG-2"]);
    const added = await as(adminToken, "POST", `/v1/admin/products/${p.id}/variants`, noSku("Negro"));
    assert.equal(added.status, 201, JSON.stringify(added.body));
    assert.equal(AdminProduct.parse(added.body).variants.at(-1)!.sku, "FOR-SIL-CON-NEG-3");
  });

  test("SKU repetido → 409 CONFLICT; modelo inexistente → 400", async () => {
    const dup = await as(adminToken, "POST", "/v1/admin/products", { ...nuevoForro, name: "Otro" });
    assert.equal(dup.status, 409);
    const badModel = await as(adminToken, "POST", "/v1/admin/products", {
      ...nuevoForro,
      name: "Otro forro",
      compatibleModelIds: ["pm_nokia"],
      variants: [{ ...nuevoForro.variants[0], sku: "OTRO-1" }],
    });
    assert.equal(badModel.status, 400);
  });

  test("editar compatibilidad cambia el filtro '¿Cuál es tu celular?'", async () => {
    const res = await as(adminToken, "PATCH", `/v1/admin/products/${productId}`, { compatibleModelIds: ["pm_galaxya15", "pm_galaxya25"] });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.compatibleModelIds.toSorted(), ["pm_galaxya15", "pm_galaxya25"]);
    assert.equal(res.body.name, nuevoForro.name); // PATCH parcial: lo demás no cambia
    const compat = await call(app, "/v1/products?phoneModelId=pm_galaxya15&category=forros");
    assert.ok(compat.body.items.some((i: { id: string }) => i.id === productId));
  });

  test("variantes: agregar, cambiar precio con oferta y validar precio anterior", async () => {
    const add = await as(adminToken, "POST", `/v1/admin/products/${productId}/variants`, {
      sku: "FOR-ACH-A25-TRA",
      label: "Transparente",
      priceCop: 22_000,
      condition: { type: "nuevo" },
    });
    assert.equal(add.status, 201);
    const variant = add.body.variants.find((v: { sku: string }) => v.sku === "FOR-ACH-A25-TRA");
    assert.equal(variant.stock, 0);

    const bad = await as(adminToken, "PATCH", `/v1/admin/variants/${variant.id}`, { priceCop: 20_000, compareAtPriceCop: 19_000 });
    assert.equal(bad.status, 400);
    const ok = await as(adminToken, "PATCH", `/v1/admin/variants/${variant.id}`, { priceCop: 18_000, compareAtPriceCop: 22_000 });
    assert.equal(ok.status, 200);
    const pub = await call(app, "/v1/products/forro-antichoque-galaxy-a25");
    const v = pub.body.variants.find((x: { id: string }) => x.id === variant.id);
    assert.equal(v.priceCop, 18_000);
    assert.equal(v.compareAtPriceCop, 22_000);
    // Quitar la oferta con null.
    const off = await as(adminToken, "PATCH", `/v1/admin/variants/${variant.id}`, { compareAtPriceCop: null });
    assert.equal(off.body.variants.find((x: { id: string }) => x.id === variant.id).compareAtPriceCop, undefined);
  });

  test("reacondicionado: IMEI solo en el admin", async () => {
    const res = await as(adminToken, "GET", "/v1/admin/products/prd_iphone11_reac");
    assert.equal(res.status, 200);
    assert.equal(res.body.variants[0].imei, "356789100000037");
    const upd = await as(adminToken, "PATCH", `/v1/admin/variants/var_ip11_64_negro_b`, {
      condition: { type: "reacondicionado", grade: "C", batteryHealth: 79 },
      imei: "356789100009999",
    });
    assert.equal(upd.status, 200);
    const pub = await call(app, "/v1/products/iphone-11-reacondicionado");
    assert.deepEqual(pub.body.variants[0].condition, { type: "reacondicionado", grade: "C", batteryHealth: 79 });
    assert.doesNotMatch(JSON.stringify(pub.body), /356789100009999/);
  });

  test("desactivar producto lo saca de la tienda pero sigue en el admin", async () => {
    assert.equal((await as(staffToken, "DELETE", `/v1/admin/products/${productId}`)).status, 403);
    assert.equal((await as(adminToken, "DELETE", `/v1/admin/products/${productId}`)).status, 200);
    assert.equal((await call(app, "/v1/products/forro-antichoque-galaxy-a25")).status, 404);
    const list = await as(staffToken, "GET", "/v1/admin/products?isActive=false");
    assert.ok(list.body.items.some((p: { id: string }) => p.id === productId));
  });

  test("listar productos en el admin con búsqueda por SKU", async () => {
    const res = await as(staffToken, "GET", "/v1/admin/products?q=ip13-128");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items.map((p: { id: string }) => p.id), ["prd_iphone13_reac"]);
  });

  test("modelos de celular: crear y editar aliases reindexa la búsqueda", async () => {
    const created = await as(adminToken, "POST", "/v1/admin/phone-models", { brand: "Xiaomi", name: "Redmi Note 15", aliases: ["note 15"], releaseYear: 2026 });
    assert.equal(created.status, 201);
    assert.equal(created.body.slug, "redmi-note-15");
    const upd = await as(adminToken, "PATCH", "/v1/admin/phone-models/pm_redminote13", { aliases: ["note 13", "rn13"] });
    assert.equal(upd.status, 200);
    const search = await call(app, "/v1/products?q=forro rn13");
    assert.deepEqual(search.body.items.map((i: { slug: string }) => i.slug), ["forro-billetera-redmi-note-13"]);
  });

  test("(0.10.0) conector: un cable Lightning universal solo le aparece a celulares Lightning", async () => {
    const res = await as(adminToken, "POST", "/v1/admin/products", {
      name: "Cable trenzado 1 m para iPhone",
      category: "cargadores",
      brand: "Genérico",
      quality: "aaa",
      connector: "lightning",
      images: [{ url: "https://res.cloudinary.com/demo/cable-iphone.png" }],
      variants: [{ sku: "CAB-LIG-1M", label: "1 metro", priceCop: 15_000, stock: 10, condition: { type: "nuevo" } }],
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const cable = AdminProduct.parse(res.body);
    assert.equal(cable.connector, "lightning");
    const shows = async (query: string) =>
      (await call(app, `/v1/products?pageSize=60&${query}`)).body.items.some((i: { id: string }) => i.id === cable.id);

    assert.deepEqual(
      [await shows("phoneModelId=pm_iphone13"), await shows("phoneModelId=pm_iphone15"), await shows("phoneModelId=pm_galaxya55")],
      [true, false, false],
    );
    assert.deepEqual([await shows("os=ios"), await shows("os=android")], [true, false]);
    // El nombre no dice "lightning", pero el conector entra al texto de búsqueda
    assert.equal(await shows("q=lightning trenzado"), true);

    // Modelo nuevo sin conector: no se adivina (un Android económico puede ser micro USB)
    const model = await as(adminToken, "POST", "/v1/admin/phone-models", { brand: "Apple", name: "iPhone SE 2022" });
    assert.equal(model.status, 201);
    assert.equal(model.body.connector, undefined);
    assert.equal(await shows(`phoneModelId=${model.body.id}`), false);
    const withConnector = await as(adminToken, "PATCH", `/v1/admin/phone-models/${model.body.id}`, { connector: "lightning" });
    assert.equal(withConnector.body.connector, "lightning");
    assert.equal(await shows(`phoneModelId=${model.body.id}`), true);

    // null quita el conector: vuelve a ser universal para todos
    const off = await as(adminToken, "PATCH", `/v1/admin/products/${cable.id}`, { connector: null });
    assert.equal(off.status, 200);
    assert.equal(off.body.connector, undefined);
    assert.equal(await shows("phoneModelId=pm_galaxya55"), true);
  });

  test("(API-15) celular sin modelo: el filtro iPhone / Android usa su marca", async () => {
    const create = async (category: string, brand: string, name: string) => {
      const res = await as(adminToken, "POST", "/v1/admin/products", {
        name,
        category,
        brand,
        images: [{ url: "https://res.cloudinary.com/demo/producto.png" }],
        variants: [{ label: "Único", priceCop: 3_000_000, stock: 2, condition: { type: "nuevo" } }],
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      return AdminProduct.parse(res.body).id;
    };
    // Así llega el catálogo real: celulares sin phoneModelId
    const iphone = await create("celulares", "apple", "iPhone 18 Pro"); // la marca no distingue mayúsculas
    const galaxy = await create("celulares", "Samsung", "Galaxy S26 Ultra");
    // Un forro sin modelos no entra al filtro por su marca: la regla es solo para celulares
    const forro = await create("forros", "Apple", "Forro MagSafe transparente");
    const shows = async (query: string, id: string) =>
      (await call(app, `/v1/products?pageSize=60&${query}`)).body.items.some((i: { id: string }) => i.id === id);

    assert.deepEqual([await shows("os=ios", iphone), await shows("os=android", iphone)], [true, false]);
    assert.deepEqual([await shows("os=ios", galaxy), await shows("os=android", galaxy)], [false, true]);
    assert.deepEqual([await shows("os=ios", forro), await shows("os=android", forro)], [false, false]);
    assert.equal(await shows("os=ios&category=celulares", iphone), true);
  });
});

describe("inventario (API-09)", () => {
  test("alerta de stock bajo y filtro lowStockOnly", async () => {
    const res = await as(staffToken, "GET", "/v1/admin/inventory?lowStockOnly=true&pageSize=60");
    assert.equal(res.status, 200);
    const inv = InventoryResponse.parse(res.body);
    assert.ok(inv.lowStockCount > 0);
    assert.equal(inv.total, inv.lowStockCount);
    assert.ok(inv.items.every((i) => i.isLowStock && i.stock <= i.lowStockThreshold));
    assert.ok(inv.items.some((i) => i.sku === "G24-128-GRI")); // stock 0
    // Un reacondicionado vendido (umbral 0) no "alerta" mientras tenga su unidad.
    assert.ok(!inv.items.some((i) => i.sku === "IP12-128-AZU-A-001"));
    const all = await as(staffToken, "GET", "/v1/admin/inventory?lowStockOnly=false&pageSize=5");
    assert.ok(all.body.total > inv.total);
  });

  test("buscar por IMEI", async () => {
    const res = await as(staffToken, "GET", "/v1/admin/inventory?q=356789100000060");
    assert.deepEqual(res.body.items.map((i: { sku: string }) => i.sku), ["IP12-128-AZU-A-001"]);
  });

  test("ajuste de stock (staff) queda en la bitácora y no permite negativos", async () => {
    const ok = await as(staffToken, "POST", "/v1/admin/variants/var_g24_128_gris/stock", { delta: 4, reason: "ingreso", note: "Llegó mercancía" });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.variant.stock, 4);
    assert.equal(ok.body.movement.stockAfter, 4);
    const neg = await as(staffToken, "POST", "/v1/admin/variants/var_g24_128_gris/stock", { delta: -10, reason: "ajuste" });
    assert.equal(neg.status, 409);
    assert.equal(neg.body.error.details.available, 4);
    assert.equal((await as(staffToken, "POST", "/v1/admin/variants/no-existe/stock", { delta: 1, reason: "ingreso" })).status, 404);
  });
});

describe("pedidos en el panel", () => {
  let code: string;

  test("listar, buscar por WhatsApp y ver detalle con estados siguientes", async () => {
    const created = await call(app, {
      method: "POST",
      url: "/v1/checkout",
      payload: validCheckout([{ variantId: "var_vidrio9d_ip11", quantity: 2 }], "transferencia"),
    });
    assert.equal(created.status, 201);
    code = created.body.order.code;
    const list = await as(staffToken, "GET", "/v1/admin/orders?q=300 123 4567");
    assert.equal(list.status, 200);
    assert.ok(list.body.items.some((o: { code: string }) => o.code === code));
    const detail = AdminOrder.parse((await as(staffToken, "GET", `/v1/admin/orders/${code}`)).body);
    assert.equal(detail.customer.whatsapp, "3001234567");
    assert.deepEqual(detail.allowedNextStatuses, ["pago_en_revision", "pagado", "cancelado"]);
    const filtered = await as(staffToken, "GET", "/v1/admin/orders?status=pendiente");
    assert.ok(filtered.body.items.every((o: { status: string }) => o.status === "pendiente"));
  });

  test("cambiar estado se ve en el rastreo público; transición inválida → 409", async () => {
    const bad = await as(staffToken, "PATCH", `/v1/admin/orders/${code}/status`, { status: "entregado" });
    assert.equal(bad.status, 409);
    assert.match(bad.body.error.message, /No se puede pasar de "Pendiente" a "Entregado"/);

    for (const status of ["pago_en_revision", "pagado"]) {
      assert.equal((await as(staffToken, "PATCH", `/v1/admin/orders/${code}/status`, { status })).status, 200);
    }
    const sent = await as(staffToken, "PATCH", `/v1/admin/orders/${code}/status`, { status: "enviado", note: "Guía Servientrega 123456" });
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.body.allowedNextStatuses, ["entregado", "cancelado"]);

    const t = OrderTracking.parse((await call(app, `/v1/orders/track/${code}`)).body);
    assert.equal(t.status, "enviado");
    assert.deepEqual(
      t.statusHistory.map((h) => h.status),
      ["pendiente", "pago_en_revision", "pagado", "enviado"],
    );
    assert.equal(t.statusHistory.at(-1)!.note, "Guía Servientrega 123456");
  });

  test("cancelar devuelve el stock", async () => {
    const before = (await db.variant.findUniqueOrThrow({ where: { id: "var_vidrio9d_ip11" } })).stock;
    const res = await as(staffToken, "PATCH", `/v1/admin/orders/${code}/status`, { status: "cancelado" });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.allowedNextStatuses, []);
    const afterStock = (await db.variant.findUniqueOrThrow({ where: { id: "var_vidrio9d_ip11" } })).stock;
    assert.equal(afterStock, before + 2);
    const mov = await db.inventoryMovement.findFirst({ where: { variantId: "var_vidrio9d_ip11", reason: "cancelacion" } });
    assert.equal(mov?.delta, 2);
    // Estado final: no se puede volver a cancelar (no duplica el stock).
    assert.equal((await as(staffToken, "PATCH", `/v1/admin/orders/${code}/status`, { status: "cancelado" })).status, 409);
  });

  test("contraentrega puede despacharse sin pago previo", async () => {
    const created = await call(app, {
      method: "POST",
      url: "/v1/checkout",
      payload: validCheckout([{ variantId: "var_vidrio9d_ip11", quantity: 1 }], "contraentrega"),
    });
    const detail = await as(staffToken, "GET", `/v1/admin/orders/${created.body.order.code}`);
    assert.deepEqual(detail.body.allowedNextStatuses, ["pagado", "enviado", "cancelado"]);
    assert.equal((await as(staffToken, "GET", "/v1/admin/orders/TC-ZZZZZZ")).status, 404);
  });

  test("toShip (0.13.0): pagados + contraentrega pendientes; no transferencias pendientes", async () => {
    const make = async (method: string) =>
      (await call(app, { method: "POST", url: "/v1/checkout", payload: validCheckout([{ variantId: "var_vidrio9d_ip11", quantity: 1 }], method) }))
        .body.order.code as string;
    const cod = await make("contraentrega");
    const transfer = await make("transferencia");
    const paid = await make("transferencia");
    assert.equal((await as(adminToken, "PATCH", `/v1/admin/orders/${paid}/status`, { status: "pagado" })).status, 200);

    const list = await as(staffToken, "GET", "/v1/admin/orders?toShip=true&pageSize=60");
    assert.equal(list.status, 200);
    const codes = list.body.items.map((o: { code: string }) => o.code);
    assert.ok(codes.includes(cod) && codes.includes(paid), "faltan pedidos por despachar");
    assert.ok(!codes.includes(transfer), "una transferencia sin pagar no se despacha");
    for (const o of list.body.items) {
      assert.ok(o.status === "pagado" || (o.status === "pendiente" && o.paymentMethod === "contraentrega"), JSON.stringify(o));
    }
    // Se combina con la búsqueda (no la pisa).
    const one = await as(staffToken, "GET", `/v1/admin/orders?toShip=true&q=${cod}`);
    assert.deepEqual(one.body.items.map((o: { code: string }) => o.code), [cod]);
  });
});

describe("(0.14.0) categorías nuevas y subcategoría", () => {
  const create = async (body: Record<string, unknown>) =>
    as(adminToken, "POST", "/v1/admin/products", {
      brand: "Genérico",
      images: [{ url: "https://res.cloudinary.com/demo/producto.png" }],
      variants: [{ label: "Único", priceCop: 1_000_000, stock: 3, condition: { type: "nuevo" } }],
      ...body,
    });
  const listed = async (query: string) =>
    (await call(app, `/v1/products?pageSize=60&${query}`)).body.items as { id: string; subcategory?: string }[];

  test("crear en una categoría nueva con subcategoría; filtro y detalle públicos la traen", async () => {
    const res = await create({ name: "iPad 11 Wi-Fi", category: "tablets", subcategory: "ipad", brand: "Apple" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const ipad = AdminProduct.parse(res.body);
    assert.equal(ipad.category, "tablets");
    assert.equal(ipad.subcategory, "ipad");

    const found = await listed("category=tablets&subcategory=ipad");
    assert.deepEqual(found.map((p) => p.id), [ipad.id]);
    assert.equal(found[0]!.subcategory, "ipad");
    assert.deepEqual(await listed("category=tablets&subcategory=tablets-android"), []);
    assert.equal((await call(app, `/v1/products/${ipad.slug}`)).body.subcategory, "ipad");
    // El panel también la ve en su lista
    const admin = await as(adminToken, "GET", "/v1/admin/products?q=ipad 11");
    assert.equal(admin.body.items.find((i: { id: string }) => i.id === ipad.id).subcategory, "ipad");
  });

  test("una subcategoría que no es de la categoría → 400; forros no tiene subcategorías", async () => {
    const wrong = await create({ name: "Tablet rara", category: "tablets", subcategory: "power-banks" });
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.error.message, /no es de tablets.*ipad, tablets-android/);
    const none = await create({ name: "Forro con subcategoría", category: "forros", subcategory: "cables" });
    assert.equal(none.status, 400);
    assert.match(none.body.error.message, /forros no tiene subcategorías/);
  });

  test("editar: cambiar la categoría quita la subcategoría que ya no aplica; null la quita", async () => {
    const res = await create({ name: "Lenovo IdeaPad Slim 3", category: "tablets", subcategory: "tablets-android", brand: "Lenovo" });
    const id = AdminProduct.parse(res.body).id;
    const moved = await as(adminToken, "PATCH", `/v1/admin/products/${id}`, { category: "computadores" });
    assert.equal(moved.status, 200);
    assert.equal(moved.body.subcategory, undefined);
    const bad = await as(adminToken, "PATCH", `/v1/admin/products/${id}`, { subcategory: "ipad" });
    assert.equal(bad.status, 400);
    const set = await as(adminToken, "PATCH", `/v1/admin/products/${id}`, { subcategory: "portatiles" });
    assert.equal(set.body.subcategory, "portatiles");
    // Cambiar otra cosa no la toca
    const renamed = await as(adminToken, "PATCH", `/v1/admin/products/${id}`, { name: "Lenovo IdeaPad Slim 3 15\"" });
    assert.equal(renamed.body.subcategory, "portatiles");
    // La búsqueda encuentra por el nombre de la subcategoría y por "laptop" (sinónimo)
    for (const q of ["portatil lenovo", "laptop"]) assert.ok((await listed(`q=${q}`)).some((p) => p.id === id), q);
    const cleared = await as(adminToken, "PATCH", `/v1/admin/products/${id}`, { subcategory: null });
    assert.equal(cleared.body.subcategory, undefined);
  });

  test("la búsqueda encuentra por el nombre de la subcategoría", async () => {
    const res = await create({ name: "Batería portátil 10.000 mAh", category: "cargadores", subcategory: "power-banks" });
    const id = AdminProduct.parse(res.body).id;
    assert.ok((await listed("q=power bank")).some((p) => p.id === id));
  });

  test("los teléfonos básicos quedan fuera del filtro iPhone / Android", async () => {
    const basic = AdminProduct.parse((await create({ name: "Nokia 6300 4G", category: "celulares", subcategory: "telefonos-basicos", brand: "Nokia" })).body);
    const smart = AdminProduct.parse((await create({ name: "Nokia G42", category: "celulares", subcategory: "smartphones", brand: "Nokia" })).body);
    const android = (await listed("os=android&category=celulares")).map((p) => p.id);
    const ios = (await listed("os=ios&category=celulares")).map((p) => p.id);
    assert.equal(android.includes(basic.id), false);
    assert.equal(ios.includes(basic.id), false);
    assert.equal(android.includes(smart.id), true);
    // Pero sí sale en celulares y en su subcategoría
    assert.ok((await listed("category=celulares&subcategory=telefonos-basicos")).some((p) => p.id === basic.id));
  });
});

describe("(0.14.0) accesorios para iPad: no son universales para celulares", () => {
  test("Apple Pencil (para-ipad) no sale en '¿Cuál es tu celular?' ni en el filtro iPhone; un universal sí", async () => {
    const create = async (name: string, subcategory?: string) => {
      const res = await as(adminToken, "POST", "/v1/admin/products", {
        name,
        category: "accesorios",
        ...(subcategory ? { subcategory } : {}),
        brand: "Apple",
        images: [{ url: "https://res.cloudinary.com/demo/accesorio.png" }],
        variants: [{ label: "Único", priceCop: 500_000, stock: 2, condition: { type: "nuevo" } }],
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      return AdminProduct.parse(res.body).id;
    };
    const pencil = await create("Apple Pencil Pro", "para-ipad");
    const popsocket = await create("Soporte magnético universal");
    const ids = async (query: string) =>
      ((await call(app, `/v1/products?pageSize=60&${query}`)).body.items as { id: string }[]).map((p) => p.id);

    for (const query of ["phoneModelId=pm_iphone13", "os=ios", "os=android"]) {
      const found = await ids(query);
      assert.equal(found.includes(pencil), false, query);
      assert.equal(found.includes(popsocket), true, query);
    }
    // Sigue en su categoría y en su subcategoría
    assert.ok((await ids("category=accesorios&subcategory=para-ipad")).includes(pencil));
  });
});
