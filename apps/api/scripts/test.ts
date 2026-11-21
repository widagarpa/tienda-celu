/**
 * Tests de la API contra Postgres real, en un schema aparte ("test") de la misma base local:
 * tus datos de desarrollo (schema "public") no se tocan.
 * 1. Borra y recrea el schema de test y aplica las migraciones (prisma migrate deploy).
 * 2. Corre node --test en serie (cada archivo resiembra la base).
 *   npm test -w apps/api                       → todos
 *   npm test -w apps/api -- test/orders.test.ts → uno
 */
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { loadEnv, testDatabaseUrl } from "./env.ts";

loadEnv();
const url = testDatabaseUrl();
const schema = new URL(url).searchParams.get("schema") ?? "public";
if (schema === "public" && !process.env.TEST_DATABASE_URL) {
  console.error("✖ La base de tests no puede ser el schema public.");
  process.exit(1);
}
const env = { ...process.env, DATABASE_URL: url, NODE_ENV: "test" };

const fail = (msg: string, detail?: unknown) => {
  if (detail) console.error(detail);
  console.error(`\n✖ ${msg}`);
  process.exit(1);
};

const admin = new PrismaClient({ datasourceUrl: url });
try {
  await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
} catch (e) {
  fail("No se pudo conectar a Postgres. ¿Está arriba? Ejecuta `npm run db:up` en la raíz (con Docker Desktop abierto).", e);
} finally {
  await admin.$disconnect();
}

const migrate = spawnSync("prisma", ["migrate", "deploy"], { stdio: ["ignore", "ignore", "pipe"], shell: true, env, encoding: "utf8" });
if (migrate.status !== 0) fail("No se pudieron aplicar las migraciones en la base de tests.", migrate.stderr);

const files = process.argv.slice(2);
const run = spawnSync(
  process.execPath,
  ["--test", "--test-concurrency=1", ...(files.length ? files : ["test/**/*.test.ts"])],
  { stdio: "inherit", env },
);
process.exit(run.status ?? 1);
