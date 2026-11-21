/**
 * npm run db:seed — catálogo inicial (API-10) + primer administrador.
 * Idempotente: se puede correr varias veces sin duplicar ni pisar el stock vendido.
 */
import { PrismaClient } from "@prisma/client";
import { seedAdmin, seedCatalog } from "../src/seed/index.ts";

const db = new PrismaClient();
try {
  const catalog = await seedCatalog(db);
  console.log(`✔ Catálogo: ${catalog.models} modelos, ${catalog.products} productos, ${catalog.variants} variantes.`);
  const admin = await seedAdmin(db, {
    email: process.env.ADMIN_EMAIL || undefined,
    password: process.env.ADMIN_PASSWORD || undefined,
    production: process.env.NODE_ENV === "production",
  });
  if (!admin) console.log("ℹ Sin ADMIN_EMAIL/ADMIN_PASSWORD: no se creó administrador.");
  else if (admin.created) {
    console.log(`✔ Administrador creado: ${admin.email}`);
    if (!process.env.ADMIN_PASSWORD) console.log("  Clave de desarrollo por defecto: ver apps/api/README.md (cámbiala con ADMIN_PASSWORD).");
  } else console.log(`ℹ El administrador ${admin.email} ya existía (su clave no se cambió).`);
} finally {
  await db.$disconnect();
}
