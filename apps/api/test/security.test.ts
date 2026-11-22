/** API-01 / API-14: salud, CORS, headers de seguridad, rate limiting, errores y OpenAPI. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { ApiError } from "@tienda-celu/contracts";
import type { FastifyInstance } from "fastify";
import { call, closeAll, makeApp, resetDb, validCheckout } from "./helpers.ts";

let app: FastifyInstance;
let limited: FastifyInstance;

before(async () => {
  await resetDb();
  app = await makeApp();
  // Sin lista blanca de localhost y con límites pequeños para poder probarlos.
  limited = await makeApp((c) => ({ ...c, rateLimit: { ...c.rateLimit, allowList: [], max: 5, checkoutMax: 2 } }));
});
after(() => closeAll(app, limited));

describe("salud (API-01)", () => {
  test("GET /health y /health/db", async () => {
    assert.deepEqual((await call(app, "/health")).body, { ok: true });
    assert.deepEqual((await call(app, "/health/db")).body, { ok: true });
  });

  test("ruta inexistente → 404 con la forma ApiError", async () => {
    const res = await call(app, "/v1/no-existe");
    assert.equal(res.status, 404);
    assert.equal(ApiError.parse(res.body).error.code, "NOT_FOUND");
  });
});

describe("seguridad (API-14)", () => {
  test("headers de seguridad", async () => {
    const res = await call(app, "/v1/phone-models");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["x-frame-options"], "SAMEORIGIN");
    assert.ok(String(res.headers["strict-transport-security"]).includes("max-age"));
    assert.match(String(res.headers["content-security-policy"]), /default-src 'none'/);
    assert.equal(res.headers["x-powered-by"], undefined);
  });

  test("CORS: permite el front configurado y no otros orígenes", async () => {
    const ok = await call(app, {
      method: "OPTIONS",
      url: "/v1/checkout",
      headers: { origin: "http://localhost:3000", "access-control-request-method": "POST" },
    });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers["access-control-allow-origin"], "http://localhost:3000");
    const evil = await call(app, { url: "/v1/products", headers: { origin: "https://sitio-malo.com" } });
    assert.equal(evil.headers["access-control-allow-origin"], undefined);
  });

  test("rate limit global → 429 RATE_LIMITED en español con retry-after", async () => {
    let last;
    for (let i = 0; i < 6; i++) last = await call(limited, "/v1/phone-models");
    assert.equal(last!.status, 429);
    assert.equal(ApiError.parse(last!.body).error.code, "RATE_LIMITED");
    assert.match(last!.body.error.message, /Demasiadas solicitudes/);
    assert.ok(Number(last!.headers["retry-after"]) > 0);
    // /health no tiene límite (monitoreo).
    assert.equal((await call(limited, "/health")).status, 200);
  });

  test("checkout tiene un límite más estricto", async () => {
    const body = validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }]);
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      statuses.push((await call(limited, { method: "POST", url: "/v1/checkout", payload: body, remoteAddress: "10.0.0.9" })).status);
    }
    assert.deepEqual(statuses, [201, 201, 429]);
  });

  test("cuerpo demasiado grande → 413", async () => {
    const res = await call(app, {
      method: "POST",
      url: "/v1/cart/quote",
      payload: { items: [], couponCode: "x".repeat(200 * 1024) },
    });
    assert.equal(res.status, 413);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  test("JSON mal formado → 400 con ApiError", async () => {
    const res = await call(app, {
      method: "POST",
      url: "/v1/cart/quote",
      payload: "{malo",
      headers: { "content-type": "application/json" },
    });
    assert.equal(res.status, 400);
    assert.equal(ApiError.parse(res.body).error.code, "VALIDATION_ERROR");
  });
});

describe("OpenAPI en /docs", () => {
  test("publica las rutas públicas y de admin generadas desde zod", async () => {
    const res = await call(app, "/docs/json");
    assert.equal(res.status, 200);
    const paths = Object.keys(res.body.paths);
    for (const p of [
      "/health",
      "/v1/products",
      "/v1/products/{slug}",
      "/v1/phone-models",
      "/v1/cart/quote",
      "/v1/checkout",
      "/v1/orders/track/{code}",
      "/v1/admin/auth/login",
      "/v1/admin/orders/{code}/status",
    ]) {
      assert.ok(paths.includes(p), `falta ${p} en OpenAPI`);
    }
    const checkout = res.body.paths["/v1/checkout"].post;
    assert.ok(checkout.requestBody.content["application/json"].schema.properties.customer);
    assert.equal((await call(app, "/docs")).status, 200);
  });
});
