import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  PhoneModel,
  Product,
  ProductListResponse,
  ProductListQuery as ProductListQuerySchema,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { normalize } from "../../lib/text.ts";
import {
  UNIVERSAL_CATEGORIES,
  publicProductInclude,
  toPhoneModel,
  toProduct,
  toSummary,
  type ProductRow,
} from "./mappers.ts";
import { buildSearchText, searchWords } from "./search.ts";

type Db = PrismaClient | Prisma.TransactionClient;
type ListQuery = z.output<typeof ProductListQuerySchema>;

/** Un producto se ve en la tienda si está activo y tiene al menos una variante activa. */
export const visibleProductWhere = {
  isActive: true,
  variants: { some: { isActive: true } },
} satisfies Prisma.ProductWhereInput;

/** Acepta id o slug del modelo (el front manda el id; un enlace compartido puede traer el slug). */
async function resolvePhoneModelId(db: Db, idOrSlug: string): Promise<string> {
  const m = await db.phoneModel.findFirst({ where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }, select: { id: true } });
  return m?.id ?? idOrSlug;
}

/**
 * Compatibilidad con un modelo de celular:
 * - es ese celular, o
 * - es un accesorio que lista ese modelo, o
 * - es un accesorio universal (categoría universal sin modelos listados).
 */
export function compatibleWhere(phoneModelId: string): Prisma.ProductWhereInput {
  return {
    OR: [
      { phoneModelId },
      { compatibleModels: { some: { phoneModelId } } },
      { category: { in: [...UNIVERSAL_CATEGORIES] }, compatibleModels: { none: {} } },
    ],
  };
}

/**
 * Filtro "Android / iPhone": celulares de ese sistema, accesorios compatibles con al menos un
 * modelo de ese sistema y accesorios universales.
 */
export function osWhere(os: "ios" | "android"): Prisma.ProductWhereInput {
  return {
    OR: [
      { phoneModel: { os } },
      { compatibleModels: { some: { phoneModel: { os } } } },
      { category: { in: [...UNIVERSAL_CATEGORIES] }, compatibleModels: { none: {} } },
    ],
  };
}

export async function listProducts(db: Db, q: ListQuery): Promise<ProductListResponse> {
  const words = searchWords(q.q);
  const and: Prisma.ProductWhereInput[] = [visibleProductWhere];

  if (q.category) and.push({ category: q.category });
  if (q.brand) and.push({ brand: { equals: q.brand, mode: "insensitive" } });
  if (q.quality) and.push({ quality: q.quality });
  if (q.condition) and.push({ variants: { some: { isActive: true, conditionType: q.condition } } });
  if (q.inStockOnly) and.push({ variants: { some: { isActive: true, stock: { gt: 0 } } } });
  if (q.phoneModelId) and.push(compatibleWhere(await resolvePhoneModelId(db, q.phoneModelId)));
  if (q.os) and.push(osWhere(q.os));
  // El precio que se filtra es el "desde" (la variante activa más barata).
  if (q.minPriceCop !== undefined) {
    and.push({ variants: { every: { OR: [{ isActive: false }, { priceCop: { gte: q.minPriceCop } }] } } });
  }
  if (q.maxPriceCop !== undefined) {
    and.push({ variants: { some: { isActive: true, priceCop: { lte: q.maxPriceCop } } } });
  }
  for (const w of words) and.push({ searchText: { contains: w } });

  // El catálogo de una tienda familiar es de cientos de productos: se ordena y pagina en memoria
  // porque "precio desde" es un agregado de variantes. Si crece a miles, desnormalizar minPriceCop.
  const rows = await db.product.findMany({ where: { AND: and }, include: publicProductInclude });

  const price = (p: ProductRow) => Math.min(...p.variants.map((v) => v.priceCop));
  const recent = (a: ProductRow, b: ProductRow) => b.createdAt.getTime() - a.createdAt.getTime() || a.name.localeCompare(b.name);
  // Lo que no se puede comprar va al final, en cualquier orden (un agotado de 2.º en la home no sirve).
  const soldOut = (p: ProductRow) => Number(!p.variants.some((v) => v.stock > 0));
  const available = (a: ProductRow, b: ProductRow) => soldOut(a) - soldOut(b);
  let sorted: ProductRow[];
  switch (q.sort) {
    case "precio_asc":
      sorted = rows.toSorted((a, b) => available(a, b) || price(a) - price(b) || recent(a, b));
      break;
    case "precio_desc":
      sorted = rows.toSorted((a, b) => available(a, b) || price(b) - price(a) || recent(a, b));
      break;
    case "recientes":
      sorted = rows.toSorted((a, b) => available(a, b) || recent(a, b));
      break;
    default: {
      // Relevancia: palabras en el nombre pesan más (quien busca "iphone 13" debe ver el iPhone 13
      // aunque esté agotado); luego disponibles; luego destacados; luego recientes.
      const nameScore = (p: ProductRow) => {
        const name = normalize(p.name);
        return words.filter((w) => name.includes(w)).length;
      };
      sorted = rows.toSorted(
        (a, b) =>
          nameScore(b) - nameScore(a) ||
          available(a, b) ||
          Number(b.isFeatured) - Number(a.isFeatured) ||
          recent(a, b),
      );
    }
  }

  const start = (q.page - 1) * q.pageSize;
  return {
    items: sorted.slice(start, start + q.pageSize).map(toSummary),
    page: q.page,
    pageSize: q.pageSize,
    total: sorted.length,
  };
}

export async function getProductBySlug(db: Db, slug: string): Promise<Product | null> {
  const row = await db.product.findFirst({ where: { slug, ...visibleProductWhere }, include: publicProductInclude });
  return row ? toProduct(row) : null;
}

export async function listPhoneModels(db: Db): Promise<PhoneModel[]> {
  const rows = await db.phoneModel.findMany({
    orderBy: [{ brand: "asc" }, { releaseYear: { sort: "desc", nulls: "last" } }, { name: "asc" }],
  });
  return rows.map(toPhoneModel);
}

export async function getPhoneModelBySlug(db: Db, slug: string): Promise<PhoneModel | null> {
  const row = await db.phoneModel.findUnique({ where: { slug } });
  return row ? toPhoneModel(row) : null;
}

/** Recalcula Product.searchText (tras crear/editar producto, variantes o modelos). */
export async function reindexProducts(db: Db, productIds: string[]): Promise<void> {
  if (productIds.length === 0) return;
  const rows = await db.product.findMany({
    where: { id: { in: productIds } },
    include: {
      variants: { where: { isActive: true }, select: { label: true, conditionType: true } },
      phoneModel: { select: { name: true, aliases: true } },
      compatibleModels: { select: { phoneModel: { select: { name: true, aliases: true } } } },
    },
  });
  for (const p of rows) {
    const searchText = buildSearchText({
      ...p,
      models: [...(p.phoneModel ? [p.phoneModel] : []), ...p.compatibleModels.map((c) => c.phoneModel)],
    });
    if (searchText !== p.searchText) await db.product.update({ where: { id: p.id }, data: { searchText } });
  }
}

