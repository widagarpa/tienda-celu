/**
 * npm run db:descriptions — pone las descripciones de src/seed/descriptions.ts en los productos que ya
 * existen (por slug) y reindexa la búsqueda. No toca precios, stock ni fotos. Idempotente.
 */
import { PrismaClient } from "@prisma/client";
import { applyProductDescriptions } from "../src/seed/index.ts";

const db = new PrismaClient();
try {
  const { updated, missing } = await applyProductDescriptions(db);
  console.log(`✔ Descripciones actualizadas: ${updated}.`);
  if (missing.length) console.log(`ℹ No están en esta base (se omitieron): ${missing.join(", ")}`);
} finally {
  await db.$disconnect();
}
