// Prisma 7: la URL de la base ya no va en schema.prisma. Prisma no lee el .env: los scripts de
// package.json lo cargan con scripts/with-env.ts. "generate" no necesita URL (por eso el ?? "").
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
