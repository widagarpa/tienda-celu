/** API-01 / API-14: salud, CORS, headers de seguridad, rate limiting, errores y OpenAPI. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { ApiError } from "@tienda-celu/contracts";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { truncateAll } from "../src/seed/index.ts";
import { STAFF, auth, call, closeAll, loginAs, makeApp, resetDb, testDb, validCheckout } from "./helpers.ts";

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

  test("en producción /docs no se publica (seguridad B4)", async () => {
    const prod = await makeApp((c) => ({ ...c, isProduction: true }));
    assert.equal((await call(prod, "/docs")).status, 404);
    assert.equal((await call(prod, "/docs/json")).status, 404);
    await prod.close();
  });
});

describe("rate limit en el panel (API-14)", () => {
  test("las peticiones rechazadas por sesión (401) o rol (403) también cuentan para el límite", async () => {
    const ip = "10.0.0.77";
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await call(limited, {
        url: "/v1/admin/orders",
        headers: { authorization: "Bearer token-falso-token-falso-token-falso" },
        remoteAddress: ip,
      });
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);

    const staffToken = await loginAs(limited, STAFF);
    const other = "10.0.0.78";
    const forbidden: number[] = [];
    for (let i = 0; i < 6; i++) {
      forbidden.push((await call(limited, { url: "/v1/admin/users", headers: auth(staffToken), remoteAddress: other })).status);
    }
    assert.deepEqual(forbidden, [403, 403, 403, 403, 403, 429]);
  });

  test("sin sesión sigue respondiendo 401 antes de validar el cuerpo", async () => {
    const res = await call(app, { method: "POST", url: "/v1/admin/users", payload: { email: "malo" } });
    assert.equal(res.status, 401);
  });
});

describe("IP real del cliente firmada por la web (INFRA-03, contrato 0.8.0)", () => {
  const SECRET = "secreto-compartido-web-api";
  let signed: FastifyInstance;

  before(async () => {
    signed = await makeApp((c) => ({ ...c, clientIpSecret: SECRET, rateLimit: { ...c.rateLimit, allowList: [], max: 100, checkoutMax: 2 } }));
  });
  after(() => signed.close());

  test("la firma del contrato (web) y la verificación de la API coinciden", async () => {
    const { clientIpHeaders } = await import("@tienda-celu/contracts");
    const { verifiedClientIp } = await import("../src/lib/client-ip.ts");
    const h = await clientIpHeaders("181.52.10.7", SECRET);
    assert.equal(verifiedClientIp(h, SECRET), "181.52.10.7");
    assert.equal(verifiedClientIp(await clientIpHeaders("2800:e2:1::5", SECRET), SECRET), "2800:e2:1::5");
    assert.equal(verifiedClientIp({ ...h, "x-client-ip": "181.52.10.8" }, SECRET), null); // IP cambiada
    assert.equal(verifiedClientIp(h, "otro-secreto"), null);
    assert.equal(verifiedClientIp(h, ""), null); // sin secreto configurado no se confía
    assert.equal(verifiedClientIp(await clientIpHeaders("181.52.10.7", SECRET, Date.now() - 120_000), SECRET), null); // vieja
    assert.equal(verifiedClientIp(await clientIpHeaders("no-es-ip", SECRET), SECRET), null);
  });

  test("detrás de la misma web, cada cliente tiene su propio límite de checkout", async () => {
    const { clientIpHeaders } = await import("@tienda-celu/contracts");
    const web = "10.20.0.5"; // todas las peticiones llegan desde el servidor de la web
    const body = validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }]);
    const as = async (client: string) =>
      (await call(signed, { method: "POST", url: "/v1/checkout", payload: body, remoteAddress: web, headers: await clientIpHeaders(client, SECRET) })).status;
    assert.deepEqual([await as("181.1.1.1"), await as("181.1.1.1"), await as("181.1.1.1")], [201, 201, 429]);
    assert.equal(await as("181.2.2.2"), 201); // otro cliente no queda bloqueado por el primero
  });

  test("un encabezado falso no sirve: cuenta para la IP de la conexión", async () => {
    const body = validCheckout([{ variantId: "var_vidrio9d_ip13", quantity: 1 }]);
    const forged = (n: number) => ({
      "x-client-ip": `9.9.9.${n}`,
      "x-client-ip-ts": String(Math.floor(Date.now() / 1000)),
      "x-client-ip-sig": "0".repeat(64),
    });
    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      statuses.push((await call(signed, { method: "POST", url: "/v1/checkout", payload: body, remoteAddress: "10.30.0.9", headers: forged(i) })).status);
    }
    assert.deepEqual(statuses, [201, 201, 429]); // cambiar la IP falsa en cada intento no evita el límite
  });
});

describe("guardas de la base de tests (Prisma 7)", () => {
  test("truncateAll no vacía el schema public", async () => {
    // Cliente falso: la prueba nunca toca una base real, aunque la guarda fallara.
    let truncated = false;
    const fake = {
      $queryRaw: async () => [{ schema: "public" }],
      $executeRawUnsafe: async () => void (truncated = true),
    } as unknown as PrismaClient;
    await assert.rejects(truncateAll(fake), /public/);
    assert.equal(truncated, false);
  });

  test("testDb exige un ?schema= distinto de public", () => {
    const original = process.env.DATABASE_URL;
    try {
      for (const url of ["postgresql://u:p@localhost:5433/db", "postgresql://u:p@localhost:5433/db?schema=public"]) {
        process.env.DATABASE_URL = url;
        assert.throws(() => testDb(), /schema/, url);
      }
    } finally {
      process.env.DATABASE_URL = original;
    }
  });
});
