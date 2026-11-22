import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** URL de desarrollo del docker-compose de la raíz (puerto 5433). */
export const DEV_DATABASE_URL = "postgresql://tiendacelu:tiendacelu_dev@localhost:5433/tiendacelu";

/** Carga ../../.env si existe (sin pisar variables ya definidas) y pone defaults de desarrollo. */
export function loadEnv(): void {
  const file = fileURLToPath(new URL("../../../.env", import.meta.url));
  if (existsSync(file)) process.loadEnvFile(file);
  process.env.DATABASE_URL ??= DEV_DATABASE_URL;
}

/** La base de tests usa un schema aparte de la misma base local, para no tocar los datos de desarrollo. */
export function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const url = new URL(process.env.DATABASE_URL ?? DEV_DATABASE_URL);
  url.searchParams.set("schema", "test");
  return url.toString();
}
