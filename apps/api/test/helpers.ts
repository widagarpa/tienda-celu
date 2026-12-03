import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance, InjectOptions } from "fastify";
import { buildApp } from "../src/app.ts";
import { createDb } from "../src/db.ts";
import { loadConfig, type Config } from "../src/config.ts";
import { hashPassword } from "../src/modules/admin/password.ts";
import { seedAdmin, seedCatalog, seedSubcategories, truncateAll } from "../src/seed/index.ts";

export const ADMIN = { email: "admin@test.co", password: "clave-de-prueba-123" };
export const STAFF = { email: "staff@test.co", password: "clave-de-staff-456" };

let db: PrismaClient | undefined;

/** Cliente de la base de TEST. Se niega a correr contra la base de desarrollo. */
export function testDb(): PrismaClient {
  // Sin ?schema= (o con public) el SQL crudo de los tests caería en los datos reales. truncateAll revisa además
  // current_schema() en la base.
  const schema = URL.canParse(process.env.DATABASE_URL ?? "") ? new URL(process.env.DATABASE_URL!).searchParams.get("schema") : null;
  if (!schema || schema === "public") {
    throw new Error("Los tests deben correr con `npm test -w apps/api` y un ?schema= propio (nunca public).");
  }
  db ??= createDb();
  return db;
}

/** Base limpia con el catálogo del seed, un admin y un staff. */
export async function resetDb(): Promise<PrismaClient> {
  const client = testDb();
  await truncateAll(client);
  await seedSubcategories(client);
  await seedCatalog(client);
  await seedAdmin(client, { ...ADMIN, production: false });
  await client.staffUser.create({
    data: { email: STAFF.email, name: "Vendedora", role: "staff", passwordHash: await hashPassword(STAFF.password) },
  });
  return client;
}

export async function makeApp(overrides: (c: Config) => Config = (c) => c): Promise<FastifyInstance> {
  // Los tests nunca suben fotos a la cuenta real, aunque el .env tenga CLOUDINARY_URL (images.test.ts usa uno falso).
  // Sin topes de pedidos: las suites hacen muchos pedidos con el mismo WhatsApp (orders.test.ts prueba los topes).
  const base = { ...loadConfig(), cloudinary: null, cloudinaryProblem: null, orderLimits: { pendingPerWhatsapp: 0, perIpPerDay: 0 } };
  const app = await buildApp({ db: testDb(), config: overrides(base), logger: false });
  await app.ready();
  return app;
}

export async function closeAll(...apps: FastifyInstance[]): Promise<void> {
  for (const a of apps) await a.close();
  await db?.$disconnect();
  db = undefined;
}

/** inject + JSON. */
export async function call<T = any>(app: FastifyInstance, opts: InjectOptions | string) {
  const res = await app.inject(opts);
  let body: T;
  try {
    body = JSON.parse(res.body) as T;
  } catch {
    body = res.body as T;
  }
  return { status: res.statusCode, body, headers: res.headers };
}

export async function loginAs(app: FastifyInstance, who: { email: string; password: string }): Promise<string> {
  const res = await call(app, { method: "POST", url: "/v1/admin/auth/login", payload: who });
  if (res.status !== 200) throw new Error(`login falló: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

/** Detalle del pedido como lo ve su cliente (POST con el WhatsApp del pedido). */
export async function trackDetail(app: FastifyInstance, code: string) {
  const { customerWhatsapp: whatsapp } = await testDb().order.findUniqueOrThrow({ where: { code: code.toUpperCase() } });
  return call(app, { method: "POST", url: `/v1/orders/track/${code}`, payload: { whatsapp } });
}

export const auth = (token: string) => ({ authorization: `Bearer ${token}` });

export const validCheckout = (items: { variantId: string; quantity: number }[], paymentMethod = "contraentrega") => ({
  customer: { name: "Laura Gómez", whatsapp: "+57 300 123 4567", email: "laura@example.com" },
  shipping: { department: "Risaralda", city: "Pereira", address: "Calle 10 # 43-20", neighborhood: "Álamos" },
  items,
  paymentMethod,
  acceptsTerms: true,
});
