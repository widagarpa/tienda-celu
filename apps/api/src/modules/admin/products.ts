/** CRUD de productos, variantes, compatibilidad, inventario y modelos de celular (API-08 / API-09). */
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  AdminProduct,
  AdminProductListResponse,
  InventoryMovement,
  InventoryResponse,
  PhoneModel,
  AdminPhoneModelCreate as AdminPhoneModelCreateSchema,
  AdminPhoneModelUpdate as AdminPhoneModelUpdateSchema,
  AdminProductCreate as AdminProductCreateSchema,
  AdminProductListQuery as AdminProductListQuerySchema,
  AdminProductUpdate as AdminProductUpdateSchema,
  AdminVariantCreate as AdminVariantCreateSchema,
  AdminVariantUpdate as AdminVariantUpdateSchema,
  InventoryQuery as InventoryQuerySchema,
  StockAdjustment as StockAdjustmentSchema,
} from "@tienda-celu/contracts";
import type { Category } from "@tienda-celu/contracts";
import type { z } from "zod";
import { AppError, badRequest, conflict, notFound } from "../../errors.ts";
import { normalize, slugify } from "../../lib/text.ts";
import { adminProductInclude, isLowStock, osFromBrand, toAdminProduct, toPhoneModel } from "../catalog/mappers.ts";
import { reindexProducts } from "../catalog/service.ts";

type Tx = Prisma.TransactionClient;
type ProductCreate = z.output<typeof AdminProductCreateSchema>;
type ProductUpdate = z.output<typeof AdminProductUpdateSchema>;
type VariantCreate = z.output<typeof AdminVariantCreateSchema>;
type VariantUpdate = z.output<typeof AdminVariantUpdateSchema>;
type ProductListQuery = z.output<typeof AdminProductListQuerySchema>;
type InventoryQuery = z.output<typeof InventoryQuerySchema>;
type StockAdjustment = z.output<typeof StockAdjustmentSchema>;

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export async function getAdminProduct(db: PrismaClient | Tx, id: string): Promise<AdminProduct> {
  const row = await db.product.findUnique({ where: { id }, include: adminProductInclude });
  if (!row) throw notFound("No existe ese producto.");
  return toAdminProduct(row);
}

export async function listAdminProducts(db: PrismaClient, q: ProductListQuery): Promise<AdminProductListResponse> {
  const words = q.q ? normalize(q.q).split(/\s+/).filter(Boolean) : [];
  const where: Prisma.ProductWhereInput = {
    ...(q.category ? { category: q.category } : {}),
    ...(q.isActive !== undefined ? { isActive: q.isActive } : {}),
    AND: words.map((w) => ({
      OR: [{ searchText: { contains: w } }, { variants: { some: { sku: { contains: w, mode: "insensitive" } } } }],
    })),
  };
  const [total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      include: adminProductInclude,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return {
    items: rows.map((p) => {
      const active = p.variants.filter((v) => v.isActive);
      const priced = active.length ? active : p.variants;
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
        subcategory: p.subcategory ?? undefined,
        brand: p.brand,
        imageUrl: toAdminProduct(p).images[0]!.url,
        minPriceCop: priced.length ? Math.min(...priced.map((v) => v.priceCop)) : 0,
        totalStock: active.reduce((s, v) => s + v.stock, 0),
        variantCount: p.variants.length,
        lowStockVariants: p.variants.filter(isLowStock).length,
        isActive: p.isActive,
        isFeatured: p.isFeatured,
        updatedAt: p.updatedAt.toISOString(),
      };
    }),
    page: q.page,
    pageSize: q.pageSize,
    total,
  };
}

// ---------------------------------------------------------------------------
// Validaciones de negocio
// ---------------------------------------------------------------------------

const SKU_STOPWORDS = new Set(["de", "del", "la", "el", "los", "las", "para", "con", "y", "en", "a"]);

/** "Forro de silicona para control PS5" + "Negro" → "FOR-SIL-CON-NEG". Solo A-Z, 0-9 y guiones. */
export function skuBase(productName: string, label: string): string {
  const words = (s: string) =>
    normalize(s)
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter((w) => w && !SKU_STOPWORDS.has(w.toLowerCase()));
  // Números completos ("128", "256GB" → "256G"); palabras: 3 letras.
  const part = (w: string) => (/^\d/.test(w) ? w.slice(0, 4) : w.slice(0, 3));
  const parts = [...words(productName).slice(0, 3), ...words(label).slice(0, 3)].map(part);
  return (parts.join("-") || "VAR").slice(0, 56);
}

/** SKU libre en la base: la base y, si ya existe, -2, -3… (también entre variantes del mismo pedido). */
async function autoSku(tx: Tx, productName: string, label: string): Promise<string> {
  const base = skuBase(productName, label);
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!(await tx.variant.findUnique({ where: { sku: candidate }, select: { id: true } }))) return candidate;
  }
  return `${base}-${Date.now().toString(36).toUpperCase()}`;
}

function checkVariant(v: Partial<VariantCreate>): void {
  if (v.compareAtPriceCop != null && v.priceCop !== undefined && v.compareAtPriceCop <= v.priceCop) {
    throw badRequest("El precio anterior debe ser mayor que el precio actual (o déjalo vacío).", {
      field: "compareAtPriceCop",
    });
  }
}

async function checkModels(tx: Tx, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const found = await tx.phoneModel.count({ where: { id: { in: ids } } });
  if (found !== new Set(ids).size) throw badRequest("Algún modelo de celular no existe.", { field: "compatibleModelIds" });
}

function variantData(v: VariantUpdate) {
  const condition = v.condition;
  return {
    ...(v.sku !== undefined ? { sku: v.sku } : {}),
    ...(v.label !== undefined ? { label: v.label } : {}),
    ...(v.attributes !== undefined ? { attributes: v.attributes } : {}),
    ...(v.priceCop !== undefined ? { priceCop: v.priceCop } : {}),
    ...(v.compareAtPriceCop !== undefined ? { compareAtPriceCop: v.compareAtPriceCop } : {}),
    ...(v.imei !== undefined ? { imei: v.imei || null } : {}),
    ...(v.serial !== undefined ? { serial: v.serial || null } : {}),
    ...(v.lowStockThreshold !== undefined ? { lowStockThreshold: v.lowStockThreshold } : {}),
    ...(v.isActive !== undefined ? { isActive: v.isActive } : {}),
    ...(condition
      ? condition.type === "reacondicionado"
        ? { conditionType: "reacondicionado" as const, grade: condition.grade, batteryHealth: condition.batteryHealth }
        : { conditionType: "nuevo" as const, grade: null, batteryHealth: null }
      : {}),
  };
}

async function uniqueSlug(tx: Tx, base: string, ignoreId?: string): Promise<string> {
  const root = slugify(base) || "producto";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? root : `${root}-${i}`;
    const taken = await tx.product.findUnique({ where: { slug }, select: { id: true } });
    if (!taken || taken.id === ignoreId) return slug;
  }
}

async function createVariantRow(
  tx: Tx,
  product: { id: string; name: string },
  v: VariantCreate,
  position: number,
  userId: string,
) {
  checkVariant(v);
  const productId = product.id;
  const stock = v.stock ?? 0;
  const row = await tx.variant.create({
    data: {
      productId,
      position,
      stock,
      attributes: v.attributes ?? {},
      ...variantData(v),
      // (0.13.0) Sin SKU, la API lo genera: no hay que inventar códigos al cargar el inventario.
      sku: v.sku ?? (await autoSku(tx, product.name, v.label)),
      label: v.label,
      priceCop: v.priceCop,
    },
  });
  if (v.images?.length) {
    await tx.productImage.createMany({
      data: v.images.map((img, i) => ({ productId, variantId: row.id, url: img.url, alt: img.alt ?? "", position: i })),
    });
  }
  if (stock > 0) {
    await tx.inventoryMovement.create({
      data: { variantId: row.id, delta: stock, stockAfter: stock, reason: "ingreso", note: "Stock inicial", userId },
    });
  }
  return row;
}

// ---------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------

/** (0.17.0) Claves de las subcategorías activas de la categoría (tabla del panel), en su orden. */
async function activeSubcategoryKeys(tx: Tx, category: Category): Promise<string[]> {
  const rows = await tx.subcategory.findMany({ where: { category, isActive: true }, orderBy: { position: "asc" }, select: { key: true } });
  return rows.map((s) => s.key);
}

/** La subcategoría tiene que ser una activa de su categoría. */
function checkSubcategory(category: Category, subcategory: string | null | undefined, valid: string[]): void {
  if (!subcategory || valid.includes(subcategory)) return;
  throw badRequest(
    valid.length
      ? `La subcategoría "${subcategory}" no es de ${category}. Usa una de: ${valid.join(", ")}.`
      : `La categoría ${category} no tiene subcategorías.`,
    { field: "subcategory" },
  );
}

export async function createProduct(db: PrismaClient, input: ProductCreate, userId: string): Promise<AdminProduct> {
  // Los SKU vacíos los genera la API (únicos); solo se comparan los que escribió el usuario.
  const skus = input.variants.flatMap((v) => (v.sku ? [v.sku] : []));
  if (new Set(skus).size !== skus.length) throw badRequest("Hay SKUs repetidos entre las variantes.", { field: "variants" });
  checkSubcategory(input.category, input.subcategory, await activeSubcategoryKeys(db, input.category));

  return db.$transaction(async (tx) => {
    await checkModels(tx, [...(input.compatibleModelIds ?? []), ...(input.phoneModelId ? [input.phoneModelId] : [])]);
    if (input.slug && (await tx.product.findUnique({ where: { slug: input.slug } }))) {
      throw conflict("Ya existe un producto con ese slug.", { field: "slug" });
    }
    const product = await tx.product.create({
      data: {
        slug: input.slug ?? (await uniqueSlug(tx, input.name)),
        name: input.name,
        description: input.description ?? "",
        category: input.category,
        subcategory: input.subcategory ?? null,
        brand: input.brand,
        quality: input.quality ?? null,
        phoneModelId: input.phoneModelId ?? null,
        connector: input.connector ?? null,
        warrantyMonths: input.warrantyMonths ?? 0,
        tags: input.tags ?? [],
        isFeatured: input.isFeatured ?? false,
        isActive: input.isActive ?? true,
        images: { create: input.images.map((img, i) => ({ url: img.url, alt: img.alt ?? "", position: i })) },
        compatibleModels: { create: [...new Set(input.compatibleModelIds ?? [])].map((phoneModelId) => ({ phoneModelId })) },
      },
    });
    for (const [i, v] of input.variants.entries()) await createVariantRow(tx, product, v, i, userId);
    await reindexProducts(tx, [product.id]);
    return getAdminProduct(tx, product.id);
  });
}

export async function updateProduct(db: PrismaClient, id: string, input: ProductUpdate): Promise<AdminProduct> {
  return db.$transaction(async (tx) => {
    const current = await tx.product.findUnique({ where: { id }, select: { id: true, category: true, subcategory: true } });
    if (!current) throw notFound("No existe ese producto.");
    const category = input.category ?? current.category;
    const categoryChanged = category !== current.category;
    const valid = await activeSubcategoryKeys(tx, category);
    // Reenviar la que ya tiene (aunque esté desactivada) sin cambiar de categoría no es un cambio.
    if (categoryChanged || input.subcategory !== current.subcategory) checkSubcategory(category, input.subcategory, valid);
    // Si cambia la categoría sin mandar subcategoría, la anterior se quita cuando no es de la nueva.
    const subcategory =
      input.subcategory !== undefined
        ? input.subcategory
        : categoryChanged && current.subcategory && !valid.includes(current.subcategory)
          ? null
          : undefined;
    await checkModels(tx, [...(input.compatibleModelIds ?? []), ...(input.phoneModelId ? [input.phoneModelId] : [])]);
    if (input.slug) {
      const taken = await tx.product.findUnique({ where: { slug: input.slug }, select: { id: true } });
      if (taken && taken.id !== id) throw conflict("Ya existe un producto con ese slug.", { field: "slug" });
    }
    await tx.product.update({
      where: { id },
      data: {
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(subcategory !== undefined ? { subcategory } : {}),
        ...(input.brand !== undefined ? { brand: input.brand } : {}),
        ...(input.quality !== undefined ? { quality: input.quality } : {}),
        ...(input.phoneModelId !== undefined ? { phoneModelId: input.phoneModelId } : {}),
        ...(input.connector !== undefined ? { connector: input.connector } : {}),
        ...(input.warrantyMonths !== undefined ? { warrantyMonths: input.warrantyMonths } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    if (input.images) {
      // Reemplaza las fotos generales; las fotos propias de cada variante se conservan.
      await tx.productImage.deleteMany({ where: { productId: id, variantId: null } });
      await tx.productImage.createMany({
        data: input.images.map((img, i) => ({ productId: id, url: img.url, alt: img.alt ?? "", position: i })),
      });
    }
    if (input.compatibleModelIds) {
      await tx.productCompatibility.deleteMany({ where: { productId: id } });
      await tx.productCompatibility.createMany({
        data: [...new Set(input.compatibleModelIds)].map((phoneModelId) => ({ productId: id, phoneModelId })),
      });
    }
    await reindexProducts(tx, [id]);
    return getAdminProduct(tx, id);
  });
}

/** Borrado lógico: deja de verse en la tienda; pedidos e inventario conservan su historial. */
export async function deactivateProduct(db: PrismaClient, id: string): Promise<void> {
  const res = await db.product.updateMany({ where: { id }, data: { isActive: false } });
  if (res.count === 0) throw notFound("No existe ese producto.");
}

// ---------------------------------------------------------------------------
// Variantes y stock
// ---------------------------------------------------------------------------

export async function createVariant(db: PrismaClient, productId: string, input: VariantCreate, userId: string) {
  return db.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId }, select: { id: true, name: true } });
    if (!product) throw notFound("No existe ese producto.");
    const count = await tx.variant.count({ where: { productId } });
    await createVariantRow(tx, product, input, count, userId);
    await reindexProducts(tx, [productId]);
    return getAdminProduct(tx, productId);
  });
}

/**
 * Edita una variante. El stock se cambia con el ajuste de inventario (queda en la bitácora);
 * si llega `stock` aquí se registra como ajuste por la diferencia.
 */
export async function updateVariant(db: PrismaClient, id: string, input: VariantUpdate, userId: string) {
  return db.$transaction(async (tx) => {
    const current = await tx.variant.findUnique({ where: { id } });
    if (!current) throw notFound("No existe esa variante.");
    checkVariant({
      priceCop: input.priceCop ?? current.priceCop,
      compareAtPriceCop: input.compareAtPriceCop !== undefined ? input.compareAtPriceCop : current.compareAtPriceCop,
    });
    await tx.variant.update({ where: { id }, data: variantData(input) });
    if (input.images) {
      await tx.productImage.deleteMany({ where: { variantId: id } });
      await tx.productImage.createMany({
        data: input.images.map((img, i) => ({
          productId: current.productId,
          variantId: id,
          url: img.url,
          alt: img.alt ?? "",
          position: i,
        })),
      });
    }
    if (input.stock !== undefined && input.stock !== current.stock) {
      await applyStockDelta(tx, id, input.stock - current.stock, "ajuste", "Edición de la variante", userId);
    }
    await reindexProducts(tx, [current.productId]);
    return getAdminProduct(tx, current.productId);
  });
}

export async function deactivateVariant(db: PrismaClient, id: string) {
  const v = await db.variant.findUnique({ where: { id }, select: { productId: true } });
  if (!v) throw notFound("No existe esa variante.");
  await db.variant.update({ where: { id }, data: { isActive: false } });
  await reindexProducts(db, [v.productId]);
  return getAdminProduct(db, v.productId);
}

/** Suma/resta stock de forma atómica y deja el movimiento en la bitácora. */
export async function applyStockDelta(
  tx: Tx,
  variantId: string,
  delta: number,
  reason: "venta" | "cancelacion" | "ajuste" | "ingreso",
  note: string | undefined,
  userId: string | null,
  orderId?: string,
) {
  const updated = await tx.$queryRaw<{ stock: number }[]>`
    UPDATE "Variant" SET "stock" = "stock" + ${delta}, "updatedAt" = now()
    WHERE "id" = ${variantId} AND "stock" + ${delta} >= 0
    RETURNING "stock"`;
  if (updated.length === 0) {
    const exists = await tx.variant.findUnique({ where: { id: variantId }, select: { stock: true } });
    if (!exists) throw notFound("No existe esa variante.");
    throw new AppError("CONFLICT", `No se puede dejar el stock en negativo (hay ${exists.stock}).`, {
      available: exists.stock,
    });
  }
  return tx.inventoryMovement.create({
    data: { variantId, delta, stockAfter: updated[0]!.stock, reason, note, userId, orderId },
  });
}

export async function adjustStock(db: PrismaClient, variantId: string, input: StockAdjustment, userId: string) {
  return db.$transaction(async (tx) => {
    const movement = await applyStockDelta(tx, variantId, input.delta, input.reason, input.note, userId);
    const variant = await tx.variant.findUniqueOrThrow({ where: { id: variantId } });
    const product = await getAdminProduct(tx, variant.productId);
    return {
      variant: product.variants.find((v) => v.id === variantId)!,
      movement: toMovement(movement, null),
    };
  });
}

function toMovement(
  m: Prisma.InventoryMovementGetPayload<object>,
  orderCode: string | null,
): InventoryMovement {
  return {
    id: m.id,
    delta: m.delta,
    stockAfter: m.stockAfter,
    reason: m.reason,
    note: m.note ?? undefined,
    orderCode: orderCode ?? undefined,
    at: m.createdAt.toISOString(),
  };
}

export async function listMovements(db: PrismaClient, variantId: string): Promise<InventoryMovement[]> {
  const rows = await db.inventoryMovement.findMany({
    where: { variantId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
  });
  const orderIds = [...new Set(rows.flatMap((r) => (r.orderId ? [r.orderId] : [])))];
  const orders = await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, code: true } });
  const code = new Map(orders.map((o) => [o.id, o.code]));
  return rows.map((r) => toMovement(r, r.orderId ? (code.get(r.orderId) ?? null) : null));
}

// ---------------------------------------------------------------------------
// Inventario con alerta de stock bajo
// ---------------------------------------------------------------------------

export async function inventory(db: PrismaClient, q: InventoryQuery): Promise<InventoryResponse> {
  const words = q.q ? normalize(q.q).split(/\s+/).filter(Boolean) : [];
  const where: Prisma.VariantWhereInput = {
    ...(q.category ? { product: { category: q.category } } : {}),
    AND: words.map((w) => ({
      OR: [
        { sku: { contains: w, mode: "insensitive" } },
        { label: { contains: w, mode: "insensitive" } },
        { imei: { contains: w } },
        { serial: { contains: w, mode: "insensitive" } },
        { product: { searchText: { contains: w } } },
      ],
    })),
  };
  // "stock <= umbral" compara dos columnas: se resuelve con SQL y se filtra por ids.
  const lowIds = (
    await db.$queryRaw<{ id: string }[]>`
      SELECT v."id" FROM "Variant" v JOIN "Product" p ON p."id" = v."productId"
      WHERE v."isActive" AND p."isActive" AND v."stock" <= v."lowStockThreshold"`
  ).map((r) => r.id);
  const finalWhere: Prisma.VariantWhereInput = q.lowStockOnly ? { ...where, id: { in: lowIds } } : where;

  const [total, rows] = await Promise.all([
    db.variant.count({ where: finalWhere }),
    db.variant.findMany({
      where: finalWhere,
      include: { product: { select: { id: true, name: true, slug: true, category: true, isActive: true } } },
      orderBy: [{ stock: "asc" }, { product: { name: "asc" } }, { position: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return {
    items: rows.map((v) => ({
      variantId: v.id,
      productId: v.product.id,
      productName: v.product.name,
      productSlug: v.product.slug,
      category: v.product.category,
      sku: v.sku,
      label: v.label,
      priceCop: v.priceCop,
      stock: v.stock,
      lowStockThreshold: v.lowStockThreshold,
      isLowStock: v.product.isActive && isLowStock(v),
      condition: v.conditionType,
      imei: v.imei ?? undefined,
      serial: v.serial ?? undefined,
      isActive: v.isActive && v.product.isActive,
    })),
    page: q.page,
    pageSize: q.pageSize,
    total,
    lowStockCount: lowIds.length,
  };
}

// ---------------------------------------------------------------------------
// Modelos de celular
// ---------------------------------------------------------------------------

type PhoneModelCreate = z.output<typeof AdminPhoneModelCreateSchema>;
type PhoneModelUpdate = z.output<typeof AdminPhoneModelUpdateSchema>;

export async function createPhoneModel(db: PrismaClient, input: PhoneModelCreate): Promise<PhoneModel> {
  const slug = input.slug ?? slugify(input.name);
  try {
    const row = await db.phoneModel.create({
      data: {
        slug,
        brand: input.brand,
        name: input.name,
        aliases: input.aliases ?? [],
        releaseYear: input.releaseYear ?? null,
        os: input.os ?? osFromBrand(input.brand),
        connector: input.connector ?? null,
      },
    });
    return toPhoneModel(row);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw conflict("Ya existe un modelo con ese slug.", { field: "slug" });
    }
    throw e;
  }
}

export async function updatePhoneModel(db: PrismaClient, id: string, input: PhoneModelUpdate): Promise<PhoneModel> {
  return db.$transaction(async (tx) => {
    const current = await tx.phoneModel.findUnique({ where: { id } });
    if (!current) throw notFound("No existe ese modelo de celular.");
    if (input.slug && input.slug !== current.slug && (await tx.phoneModel.findUnique({ where: { slug: input.slug } }))) {
      throw conflict("Ya existe un modelo con ese slug.", { field: "slug" });
    }
    const row = await tx.phoneModel.update({
      where: { id },
      data: {
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.brand !== undefined ? { brand: input.brand } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.aliases !== undefined ? { aliases: input.aliases } : {}),
        ...(input.releaseYear !== undefined ? { releaseYear: input.releaseYear } : {}),
        ...(input.os !== undefined ? { os: input.os ?? osFromBrand(input.brand ?? current.brand) } : {}),
        ...(input.connector !== undefined ? { connector: input.connector } : {}),
      },
    });
    // El nombre y los aliases forman parte del texto de búsqueda de sus productos.
    const related = await tx.product.findMany({
      where: { OR: [{ phoneModelId: id }, { compatibleModels: { some: { phoneModelId: id } } }] },
      select: { id: true },
    });
    await reindexProducts(tx, related.map((p) => p.id));
    return toPhoneModel(row);
  });
}
