import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

export type Db = PrismaClient;

/**
 * Conexión a Postgres con el driver `pg` (Prisma 7 ya no trae motor propio).
 * `pg` ignora `?schema=` de la URL (los tests usan schema=test_*). Se pasa dos veces: al adaptador,
 * para las consultas de Prisma, y como search_path, para el SQL crudo ($queryRaw, TRUNCATE de los
 * tests). Sin search_path ese SQL caería en public.
 */
export function pgAdapter(url = process.env.DATABASE_URL ?? ""): PrismaPg {
  const schema = new URL(url).searchParams.get("schema") ?? undefined;
  return new PrismaPg(
    {
      connectionString: url,
      // Prisma 6 cortaba a los 5 s si la base no respondía; pg por defecto espera para siempre.
      connectionTimeoutMillis: 5_000,
      ...(schema && { options: `-c search_path="${schema.replaceAll('"', '""')}"` }),
    },
    schema ? { schema } : undefined,
  );
}

export function createDb(url?: string): PrismaClient {
  return new PrismaClient({
    adapter: pgAdapter(url),
    log: process.env.PRISMA_LOG === "1" ? ["query", "warn", "error"] : ["warn", "error"],
  });
}
