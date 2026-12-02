/** API-18: gestión de empleados del panel. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { StaffAccount, StaffListResponse } from "@tienda-celu/contracts";
import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { hashPassword } from "../src/modules/admin/password.ts";
import { ADMIN, STAFF, auth, call, closeAll, loginAs, makeApp, resetDb } from "./helpers.ts";

let app: FastifyInstance;
let db: PrismaClient;
let adminToken: string;

before(async () => {
  db = await resetDb();
  app = await makeApp();
  adminToken = await loginAs(app, ADMIN);
});
after(() => closeAll(app));

const as = (token: string, method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  call(app, { method, url, headers: auth(token), ...(payload ? { payload } : {}) });
const login = (email: string, password: string) =>
  call(app, { method: "POST", url: "/v1/admin/auth/login", payload: { email, password } });

describe("empleados (API-18)", () => {
  let vendedoraId: string;

  test("solo el admin ve y crea empleados", async () => {
    const staffToken = await loginAs(app, STAFF);
    assert.equal((await as(staffToken, "GET", "/v1/admin/users")).status, 403);
    const list = StaffListResponse.parse((await as(adminToken, "GET", "/v1/admin/users")).body);
    assert.equal(list.items.length, 2);
    assert.doesNotMatch(JSON.stringify(list), /scrypt|passwordHash/);

    const created = await as(adminToken, "POST", "/v1/admin/users", {
      email: " Vendedora@TiendaCelu.co ",
      name: "Camila",
      role: "staff",
      password: "clave-inicial-123",
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const account = StaffAccount.parse(created.body);
    vendedoraId = account.id;
    assert.equal(account.email, "vendedora@tiendacelu.co");
    assert.equal(account.isActive, true);
    assert.equal((await login("vendedora@tiendacelu.co", "clave-inicial-123")).status, 200);

    const dup = await as(adminToken, "POST", "/v1/admin/users", { email: "vendedora@tiendacelu.co", name: "Otra", role: "staff", password: "otra-clave-123" });
    assert.equal(dup.status, 409);
    const weak = await as(adminToken, "POST", "/v1/admin/users", { email: "x@y.co", name: "Débil", role: "staff", password: "123456" });
    assert.equal(weak.status, 400);
  });

  test("cambiar mi clave cierra mis otras sesiones", async () => {
    const t1 = (await login("vendedora@tiendacelu.co", "clave-inicial-123")).body.token;
    const t2 = (await login("vendedora@tiendacelu.co", "clave-inicial-123")).body.token;
    const wrong = await as(t1, "POST", "/v1/admin/auth/password", { currentPassword: "mala", newPassword: "clave-nueva-456" });
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.error.message, /clave actual no es correcta/);
    assert.equal((await as(t1, "POST", "/v1/admin/auth/password", { currentPassword: "clave-inicial-123", newPassword: "clave-nueva-456" })).status, 200);
    assert.equal((await as(t1, "GET", "/v1/admin/auth/me")).status, 200); // la sesión actual sigue
    assert.equal((await as(t2, "GET", "/v1/admin/auth/me")).status, 401); // las otras se cierran
    assert.equal((await login("vendedora@tiendacelu.co", "clave-inicial-123")).status, 401);
    assert.equal((await login("vendedora@tiendacelu.co", "clave-nueva-456")).status, 200);
  });

  test("desbloquear, restablecer clave y desactivar", async () => {
    for (let i = 0; i < 5; i++) await login("vendedora@tiendacelu.co", "mala");
    assert.equal((await login("vendedora@tiendacelu.co", "clave-nueva-456")).status, 401); // bloqueada desde esta IP
    // Bloqueo de la cuenta entera (en la base): el panel lo muestra.
    await db.staffUser.update({ where: { id: vendedoraId }, data: { lockedUntil: new Date(Date.now() + 15 * 60_000) } });
    const list = StaffListResponse.parse((await as(adminToken, "GET", "/v1/admin/users")).body);
    assert.ok(list.items.find((u) => u.id === vendedoraId)!.lockedUntil);

    const unlocked = await as(adminToken, "PATCH", `/v1/admin/users/${vendedoraId}`, { unlock: true });
    assert.equal(unlocked.status, 200);
    assert.equal(unlocked.body.lockedUntil, undefined);
    const token = (await login("vendedora@tiendacelu.co", "clave-nueva-456")).body.token;

    const reset = await as(adminToken, "PATCH", `/v1/admin/users/${vendedoraId}`, { password: "restablecida-789" });
    assert.equal(reset.status, 200);
    assert.equal((await as(token, "GET", "/v1/admin/auth/me")).status, 401); // sesiones cerradas
    const token2 = (await login("vendedora@tiendacelu.co", "restablecida-789")).body.token;

    const off = await as(adminToken, "PATCH", `/v1/admin/users/${vendedoraId}`, { isActive: false });
    assert.equal(off.body.isActive, false);
    assert.equal((await as(token2, "GET", "/v1/admin/auth/me")).status, 401);
    assert.equal((await login("vendedora@tiendacelu.co", "restablecida-789")).status, 401);
  });

  test("ascender a admin y nunca quedarse sin admin activo", async () => {
    const admin = await db.staffUser.findUniqueOrThrow({ where: { email: ADMIN.email } });
    const lastAdmin = await as(adminToken, "PATCH", `/v1/admin/users/${admin.id}`, { role: "staff" });
    assert.equal(lastAdmin.status, 409);
    assert.match(lastAdmin.body.error.message, /al menos un administrador activo/);
    assert.equal((await as(adminToken, "PATCH", `/v1/admin/users/${admin.id}`, { isActive: false })).status, 409);

    const staff = await db.staffUser.findUniqueOrThrow({ where: { email: STAFF.email } });
    const promoted = await as(adminToken, "PATCH", `/v1/admin/users/${staff.id}`, { role: "admin", name: "Socia" });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.body.role, "admin");
    // Con dos admins, uno ya puede pasar a staff.
    assert.equal((await as(adminToken, "PATCH", `/v1/admin/users/${admin.id}`, { role: "staff" })).status, 200);
    assert.equal((await as(adminToken, "GET", "/v1/admin/users")).status, 403); // ya no es admin
    assert.equal((await as(adminToken, "PATCH", "/v1/admin/users/no-existe", { name: "Xavier" })).status, 403);
  });
});

test("sin sesión se responde 401 antes de validar el cuerpo", async () => {
  const res = await call(app, { method: "POST", url: "/v1/admin/users", payload: { email: "malo" } });
  assert.equal(res.status, 401);
  const trade = await call(app, { method: "PUT", url: "/v1/admin/trade-in/settings", payload: {} });
  assert.equal(trade.status, 401);
});

test("cambiar clave: 5 intentos con la clave actual equivocada bloquean la cuenta y cierran la sesión", async () => {
  const email = "intentos@tiendacelu.co";
  const password = "clave-correcta-123";
  await db.staffUser.create({ data: { email, name: "Intentos", role: "staff", passwordHash: await hashPassword(password) } });
  const token = (await login(email, password)).body.token;
  const other = (await login(email, password)).body.token;

  for (let i = 1; i <= 4; i++) {
    const r = await as(token, "POST", "/v1/admin/auth/password", { currentPassword: "adivinando", newPassword: "nueva-clave-999" });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.details.remainingAttempts, 5 - i);
  }
  const fifth = await as(token, "POST", "/v1/admin/auth/password", { currentPassword: "adivinando", newPassword: "nueva-clave-999" });
  assert.equal(fifth.status, 403);
  assert.match(fifth.body.error.message, /bloqueada/);
  // Se cierran todas sus sesiones y tampoco puede entrar con la clave correcta.
  assert.equal((await as(token, "GET", "/v1/admin/auth/me")).status, 401);
  assert.equal((await as(other, "GET", "/v1/admin/auth/me")).status, 401);
  assert.equal((await login(email, password)).status, 401); // el login responde el 401 genérico
});

test("los intentos fallidos se cuentan bien aunque lleguen en paralelo", async () => {
  const email = "paralelo@tiendacelu.co";
  await db.staffUser.create({ data: { email, name: "Paralelo", role: "staff", passwordHash: await hashPassword("clave-correcta-123") } });
  const results = await Promise.all(Array.from({ length: 8 }, () => login(email, "mala")));
  assert.deepEqual(results.map((r) => r.status), Array(8).fill(401));
  // Nunca se "pierden" fallos: la base cuenta los 8 y esta IP queda bloqueada para esa cuenta.
  assert.equal((await db.staffUser.findUniqueOrThrow({ where: { email } })).failedLoginCount, 8);
  assert.equal((await login(email, "clave-correcta-123")).status, 401);
});
