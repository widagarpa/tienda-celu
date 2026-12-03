import type { PrismaClient } from "@prisma/client";
import { PhoneModel, Product, SUBCATEGORIES, type Category } from "@tienda-celu/contracts";
import { reindexProducts } from "../modules/catalog/service.ts";
import { osFromBrand } from "../modules/catalog/mappers.ts";
import { hashPassword } from "../modules/admin/password.ts";
import { seedPhoneModels, seedProducts, seedTradeInPrices, type SeedProduct } from "./data.ts";
import { DEFAULT_TRADE_IN_SETTINGS } from "../modules/tradein/calc.ts";
import { productDescriptions } from "./descriptions.ts";

/**
 * Pone las descripciones de descriptions.ts en los productos que YA existen (por slug) y reindexa la
 * búsqueda. No crea productos ni toca precios, stock, fotos ni nada más. Idempotente.
 * Uso en producción: npm run db:descriptions -w apps/api
 */
export async function applyProductDescriptions(db: PrismaClient): Promise<{ updated: number; missing: string[] }> {
  const slugs = Object.keys(productDescriptions);
  const rows = await db.product.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true, description: true } });
  const changed = rows.filter((r) => r.description !== productDescriptions[r.slug]);
  for (const r of changed) {
    await db.product.update({ where: { id: r.id }, data: { description: productDescriptions[r.slug] } });
  }
  await reindexProducts(db, changed.map((r) => r.id));
  const found = new Set(rows.map((r) => r.slug));
  return { updated: changed.length, missing: slugs.filter((s) => !found.has(s)) };
}

/**
 * Carga el catálogo inicial. Idempotente: crea lo que falta y actualiza lo que existe por id
 * (sin tocar el stock de lo que ya existe, para no pisar ventas reales).
 */
export async function seedCatalog(db: PrismaClient): Promise<{ models: number; products: number; variants: number }> {
  // Los datos del seed deben cumplir el contrato.
  for (const m of seedPhoneModels) PhoneModel.parse(m);
  for (const p of seedProducts) Product.parse({ createdAt: new Date().toISOString(), ...p });

  for (const m of seedPhoneModels) {
    const data = {
      slug: m.slug,
      brand: m.brand,
      name: m.name,
      aliases: m.aliases ?? [],
      releaseYear: m.releaseYear ?? null,
      os: m.os ?? osFromBrand(m.brand),
      connector: m.connector ?? null,
    };
    await db.phoneModel.upsert({ where: { id: m.id }, create: { id: m.id, ...data }, update: data });
  }

  let variants = 0;
  for (const p of seedProducts) {
    await upsertProduct(db, p);
    variants += p.variants.length;
  }
  await reindexProducts(
    db,
    seedProducts.map((p) => p.id!),
  );
  await seedTradeIn(db);
  return { models: seedPhoneModels.length, products: seedProducts.length, variants };
}

async function upsertProduct(db: PrismaClient, p: SeedProduct): Promise<void> {
  const id = p.id!;
  const data = {
    slug: p.slug,
    name: p.name,
    description: p.description ?? "",
    category: p.category,
    brand: p.brand,
    quality: p.quality ?? null,
    phoneModelId: p.phoneModelId ?? null,
    connector: p.connector ?? null,
    warrantyMonths: p.warrantyMonths ?? 0,
    tags: p.tags ?? [],
    isFeatured: p.isFeatured ?? false,
  };
  await db.$transaction(async (tx) => {
    await tx.product.upsert({
      where: { id },
      create: { id, ...data, isActive: true, createdAt: p.createdAt ? new Date(p.createdAt) : undefined },
      update: data,
    });
    await tx.productCompatibility.deleteMany({ where: { productId: id } });
    if (p.compatibleModelIds?.length) {
      await tx.productCompatibility.createMany({
        data: p.compatibleModelIds.map((phoneModelId) => ({ productId: id, phoneModelId })),
      });
    }
    await tx.productImage.deleteMany({ where: { productId: id } });
    await tx.productImage.createMany({
      data: p.images.map((img, i) => ({ productId: id, url: img.url, alt: img.alt ?? "", position: i })),
    });

    for (const [position, v] of p.variants.entries()) {
      const condition = v.condition;
      const vData = {
        sku: v.sku,
        label: v.label,
        attributes: v.attributes ?? {},
        priceCop: v.priceCop,
        compareAtPriceCop: v.compareAtPriceCop ?? null,
        conditionType: condition.type,
        grade: condition.type === "reacondicionado" ? condition.grade : null,
        batteryHealth: condition.type === "reacondicionado" ? condition.batteryHealth : null,
        imei: v.imei ?? null,
        serial: v.serial ?? null,
        lowStockThreshold: v.lowStockThreshold ?? 2,
        position,
      };
      const existing = await tx.variant.findUnique({ where: { id: v.id }, select: { id: true } });
      if (existing) {
        await tx.variant.update({ where: { id: v.id }, data: vData });
      } else {
        await tx.variant.create({ data: { id: v.id, productId: id, stock: v.stock, isActive: true, ...vData } });
        if (v.stock > 0) {
          await tx.inventoryMovement.create({
            data: { variantId: v.id, delta: v.stock, stockAfter: v.stock, reason: "ingreso", note: "Seed inicial" },
          });
        }
      }
      for (const [i, img] of (v.images ?? []).entries()) {
        await tx.productImage.create({ data: { productId: id, variantId: v.id, url: img.url, alt: img.alt ?? "", position: i } });
      }
    }
  });
}

/**
 * Crea el primer administrador si no existe (no cambia la clave de uno existente).
 * En producción ADMIN_EMAIL y ADMIN_PASSWORD son obligatorios.
 */
export async function seedAdmin(
  db: PrismaClient,
  opts: { email?: string; password?: string; name?: string; production: boolean },
): Promise<{ email: string; created: boolean } | null> {
  const email = (opts.email ?? (opts.production ? "" : "admin@tiendacelu.local")).trim().toLowerCase();
  const password = opts.password ?? (opts.production ? "" : "tiendacelu-dev-2026");
  if (!email || !password) return null;
  if (opts.production && password.length < 12) throw new Error("ADMIN_PASSWORD debe tener al menos 12 caracteres.");
  const existing = await db.staffUser.findUnique({ where: { email } });
  if (existing) return { email, created: false };
  await db.staffUser.create({
    data: { email, name: opts.name ?? "Administrador", role: "admin", passwordHash: await hashPassword(password) },
  });
  return { email, created: true };
}

/** Solo tests: vacía todas las tablas. */
/**
 * (0.17.0) Las subcategorías iniciales, como las siembra la migración 20261202180000_subcategorias. Solo
 * para los tests (truncateAll las borra); en una base real ya están y las maneja el panel.
 */
export async function seedSubcategories(db: PrismaClient): Promise<void> {
  const data = (Object.entries(SUBCATEGORIES) as [Category, readonly { key: string; label: string }[]][]).flatMap(([category, list]) =>
    list.map((s, position) => ({ id: `sc_${category}_${s.key}`, category, key: s.key, label: s.label, position })),
  );
  await db.subcategory.createMany({ data, skipDuplicates: true });
}

export async function truncateAll(db: PrismaClient): Promise<void> {
  const [row] = await db.$queryRaw<{ schema: string }[]>`SELECT current_schema() AS schema`;
  if (row?.schema === "public") throw new Error("truncateAll se niega a vaciar el schema public (es para tests).");
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

/**
 * Tabla de valores de retoma y reglas por defecto. Solo crea lo que falta: no pisa los valores
 * que el negocio ya ajustó desde el panel.
 */
export async function seedTradeIn(db: PrismaClient): Promise<number> {
  let created = 0;
  for (const row of seedTradeInPrices) {
    for (const [storageGb, baseValueCop] of row.storages) {
      // Precio nuevo de referencia ILUSTRATIVO: el que deja el valor base en el 65 % de la regla
      // del negocio (BIZ-07). El negocio pone los reales en el panel (Retomas → Precios).
      const newPriceCop = Math.ceil(baseValueCop / 0.65 / 10_000) * 10_000;
      const exists = await db.tradeInPrice.findUnique({
        where: { phoneModelId_storageGb: { phoneModelId: row.phoneModelId, storageGb } },
      });
      if (!exists) {
        await db.tradeInPrice.create({ data: { phoneModelId: row.phoneModelId, storageGb, baseValueCop, newPriceCop } });
        created++;
      } else if (exists.newPriceCop == null) {
        await db.tradeInPrice.update({ where: { id: exists.id }, data: { newPriceCop } }); // solo completa lo vacío
      }
    }
  }
  const current = await db.tradeInSettings.findUnique({ where: { id: "default" } });
  if (!current) {
    await db.tradeInSettings.create({ data: { id: "default", data: DEFAULT_TRADE_IN_SETTINGS } });
  } else if (current.data && typeof current.data === "object" && !("pricing" in current.data)) {
    // Agrega la regla del negocio sin tocar los demás ajustes que ya haya cambiado el admin.
    await db.tradeInSettings.update({
      where: { id: "default" },
      data: { data: { ...(current.data as object), pricing: DEFAULT_TRADE_IN_SETTINGS.pricing } },
    });
  }
  return created;
}
