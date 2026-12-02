import type { Connector, Prisma, PrismaClient } from "@prisma/client";
import {
  BASIC_PHONES_SUBCATEGORY,
  NOT_FOR_PHONES_SUBCATEGORIES,
  UNIVERSAL_CATEGORIES,
  type PhoneModel,
  type Product,
  type ProductListResponse,
  type ProductListQuery as ProductListQuerySchema,
  type ProductSummary,
  type SubcategoryItem,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { normalize } from "../../lib/text.ts";
import { publicProductInclude, toPhoneModel, toProduct, toSummary, type ProductRow } from "./mappers.ts";
import { MODEL_SUFFIXES, buildSearchText, findPhoneModel, searchWords } from "./search.ts";

type Db = PrismaClient | Prisma.TransactionClient;
type ListQuery = z.output<typeof ProductListQuerySchema>;

/** Un producto se ve en la tienda si está activo y tiene al menos una variante activa. */
export const visibleProductWhere = {
  isActive: true,
  variants: { some: { isActive: true } },
} satisfies Prisma.ProductWhereInput;

type ModelRef = { id: string; connector: Connector | null };

/** Acepta id o slug del modelo (el front manda el id; un enlace compartido puede traer el slug). */
async function resolvePhoneModel(db: Db, idOrSlug: string): Promise<ModelRef> {
  const m = await db.phoneModel.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, connector: true },
  });
  return m ?? { id: idOrSlug, connector: null };
}

/**
 * Universal = categoría universal sin modelos listados y sin conector, o con uno de estos conectores.
 * (0.14.0) Nunca los de una subcategoría que no es para celulares ("para-ipad").
 */
function universalWhere(connectors: readonly Connector[]): Prisma.ProductWhereInput {
  return {
    category: { in: [...UNIVERSAL_CATEGORIES] },
    compatibleModels: { none: {} },
    AND: [{ OR: [{ subcategory: null }, { subcategory: { notIn: [...NOT_FOR_PHONES_SUBCATEGORIES] } }] }],
    OR: [{ connector: null }, ...(connectors.length ? [{ connector: { in: [...connectors] } }] : [])],
  };
}

/**
 * Compatibilidad con un modelo de celular (misma regla que `fitsPhoneModel` del contrato):
 * - es ese celular, o
 * - es un accesorio que lista ese modelo, o
 * - es un accesorio universal que no depende de un conector, o cuyo conector es el del modelo.
 */
export function compatibleWhere(model: ModelRef): Prisma.ProductWhereInput {
  return {
    OR: [
      { phoneModelId: model.id },
      { compatibleModels: { some: { phoneModelId: model.id } } },
      universalWhere(model.connector ? [model.connector] : []),
    ],
  };
}

/**
 * Filtro "Android / iPhone": celulares de ese sistema, accesorios compatibles con al menos un
 * modelo de ese sistema y universales que le sirven a alguno de esos modelos (por conector).
 * Un celular sin modelo asociado (así llega el catálogo cargado por el panel) toma el sistema de
 * su marca, con la misma regla que `osFromBrand`: Apple → ios, el resto → android. Los teléfonos
 * básicos (subcategoría "telefonos-basicos", 0.14.0) no son ni lo uno ni lo otro: quedan fuera.
 */
async function osWhere(db: Db, os: "ios" | "android"): Promise<Prisma.ProductWhereInput> {
  const models = await db.phoneModel.findMany({ where: { os, connector: { not: null } }, select: { connector: true }, distinct: ["connector"] });
  const apple = { brand: { equals: "Apple", mode: "insensitive" } } satisfies Prisma.ProductWhereInput;
  // `not` deja por fuera los NULL en SQL: sin subcategoría también cuenta como smartphone.
  const notBasic = { OR: [{ subcategory: null }, { subcategory: { not: BASIC_PHONES_SUBCATEGORY } }] } satisfies Prisma.ProductWhereInput;
  return {
    OR: [
      { phoneModel: { os } },
      { category: "celulares", phoneModelId: null, AND: [notBasic, os === "ios" ? apple : { NOT: apple }] },
      { compatibleModels: { some: { phoneModel: { os } } } },
      universalWhere(models.flatMap((m) => (m.connector ? [m.connector] : []))),
    ],
  };
}

// --- Orden -------------------------------------------------------------------

const priceOf = (p: ProductRow) => Math.min(...p.variants.map((v) => v.priceCop));
const byRecent = (a: ProductRow, b: ProductRow) =>
  b.createdAt.getTime() - a.createdAt.getTime() || a.name.localeCompare(b.name);
/** Lo que no se puede comprar va al final, en cualquier orden (un agotado de 2.º en la home no sirve). */
const soldOut = (p: ProductRow) => Number(!p.variants.some((v) => v.stock > 0));
const byAvailable = (a: ProductRow, b: ProductRow) => soldOut(a) - soldOut(b);

/**
 * Relevancia: palabras en el nombre pesan más (quien busca "iphone 13" debe ver el iPhone 13 aunque
 * esté agotado); luego disponibles; luego destacados; luego recientes.
 */
function byRelevance(words: readonly string[]) {
  const nameScore = (p: ProductRow) => {
    const name = normalize(p.name);
    return words.filter((w) => name.includes(w)).length;
  };
  return (a: ProductRow, b: ProductRow) =>
    nameScore(b) - nameScore(a) || byAvailable(a, b) || Number(b.isFeatured) - Number(a.isFeatured) || byRecent(a, b);
}

/** "Quizás te sirva": cuántos productos sugerir y hasta cuántas palabras se relaja una búsqueda. */
const MAX_SUGGESTIONS = 8;
const MAX_RELAXED_WORDS = 8;

const wordWhere = (w: string): Prisma.ProductWhereInput => ({ searchText: { contains: w } });

/** Modelos para reconocerlos en el texto de una búsqueda (son pocos; orden fijo para empates). */
export function phoneModelsForSearch(db: Db) {
  return db.phoneModel.findMany({ select: { id: true, name: true, aliases: true, connector: true }, orderBy: { id: "asc" } });
}

/**
 * Condición de texto: todas las palabras en el producto. Si además la búsqueda nombra un modelo y algo
 * más ("cargador a05s", "audífonos iphone 13"), también vale el resto de palabras en un producto que
 * le sirva a ese modelo (misma regla del selector, con conector): así aparece un universal aunque su
 * texto no nombre el modelo. Si solo nombra el modelo ("iphone 13"), se sigue buscando como texto.
 */
async function textWhere(db: Db, words: string[]): Promise<Prisma.ProductWhereInput[]> {
  if (words.length === 0) return [];
  const allWords: Prisma.ProductWhereInput = { AND: words.map(wordWhere) };
  if (words.length < 2) return [allWords];
  const found = findPhoneModel(words, await phoneModelsForSearch(db));
  if (!found || found.rest.length === 0) return [allWords];
  return [{ OR: [allWords, { AND: [...found.rest.map(wordWhere), compatibleWhere(found.model)] }] }];
}

export async function listProducts(db: Db, q: ListQuery): Promise<ProductListResponse> {
  const words = searchWords(q.q);
  /** Todo menos las palabras: las sugerencias relajan solo el texto, no los filtros que eligió. */
  const filters: Prisma.ProductWhereInput[] = [visibleProductWhere];

  if (q.category) filters.push({ category: q.category });
  if (q.subcategory) filters.push({ subcategory: q.subcategory });
  if (q.brand) filters.push({ brand: { equals: q.brand, mode: "insensitive" } });
  if (q.quality) filters.push({ quality: q.quality });
  if (q.condition) filters.push({ variants: { some: { isActive: true, conditionType: q.condition } } });
  if (q.inStockOnly) filters.push({ variants: { some: { isActive: true, stock: { gt: 0 } } } });
  if (q.phoneModelId) filters.push(compatibleWhere(await resolvePhoneModel(db, q.phoneModelId)));
  if (q.os) filters.push(await osWhere(db, q.os));
  // El precio que se filtra es el "desde" (la variante activa más barata).
  if (q.minPriceCop !== undefined) {
    filters.push({ variants: { every: { OR: [{ isActive: false }, { priceCop: { gte: q.minPriceCop } }] } } });
  }
  if (q.maxPriceCop !== undefined) {
    filters.push({ variants: { some: { isActive: true, priceCop: { lte: q.maxPriceCop } } } });
  }

  // El catálogo de una tienda familiar es de cientos de productos: se ordena y pagina en memoria
  // porque "precio desde" es un agregado de variantes. Si crece a miles, desnormalizar minPriceCop.
  const rows = await db.product.findMany({
    where: { AND: [...filters, ...(await textWhere(db, words))] },
    include: publicProductInclude,
  });

  let sorted: ProductRow[];
  switch (q.sort) {
    case "precio_asc":
      sorted = rows.toSorted((a, b) => byAvailable(a, b) || priceOf(a) - priceOf(b) || byRecent(a, b));
      break;
    case "precio_desc":
      sorted = rows.toSorted((a, b) => byAvailable(a, b) || priceOf(b) - priceOf(a) || byRecent(a, b));
      break;
    case "recientes":
      sorted = rows.toSorted((a, b) => byAvailable(a, b) || byRecent(a, b));
      break;
    default:
      sorted = rows.toSorted(byRelevance(words));
  }

  const start = (q.page - 1) * q.pageSize;
  const result: ProductListResponse = {
    items: sorted.slice(start, start + q.pageSize).map(toSummary),
    page: q.page,
    pageSize: q.pageSize,
    total: sorted.length,
  };
  if (sorted.length > 0 || words.length < 2) return result;
  const suggestions = await suggestProducts(db, filters, words);
  return suggestions.length ? { ...result, suggestions } : result;
}

/**
 * "Quizás te sirva" (contrato 0.10.0): si una búsqueda no encuentra nada, productos disponibles que
 * tienen todas las palabras menos una, con los mismos filtros. "forro iphone 14" (no hay) → el
 * iPhone 14 ("iphone 14") y forros de otros iPhone ("forro iphone").
 */
async function suggestProducts(db: Db, filters: Prisma.ProductWhereInput[], words: string[]): Promise<ProductSummary[]> {
  if (words.length > MAX_RELAXED_WORDS) return [];
  // Nunca se quita una palabra que cambia el modelo: sin "pro", "forro iphone 13 pro" sugeriría el
  // forro del 13, que no le sirve al 13 Pro.
  const allButOne = words.flatMap((skipped, skip): Prisma.ProductWhereInput[] =>
    MODEL_SUFFIXES.has(skipped) ? [] : [{ AND: words.filter((_, i) => i !== skip).map(wordWhere) }],
  );
  if (allButOne.length === 0) return [];
  const rows = await db.product.findMany({
    where: { AND: [...filters, { variants: { some: { isActive: true, stock: { gt: 0 } } } }, { OR: allButOne }] },
    include: publicProductInclude,
  });
  return rows.toSorted(byRelevance(words)).slice(0, MAX_SUGGESTIONS).map(toSummary);
}

export async function getProductBySlug(db: Db, slug: string): Promise<Product | null> {
  const row = await db.product.findFirst({ where: { slug, ...visibleProductWhere }, include: publicProductInclude });
  return row ? toProduct(row) : null;
}

/** (0.17.0) Subcategorías activas para filtros y menú, por categoría y posición. */
export async function listSubcategories(db: Db): Promise<SubcategoryItem[]> {
  return db.subcategory.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { position: "asc" }, { label: "asc" }],
    select: { id: true, category: true, key: true, label: true, position: true },
  });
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
  // (0.17.0) El nombre de la subcategoría sale de la tabla del panel (también si está inactiva).
  const subcategories = await db.subcategory.findMany({ select: { category: true, key: true, label: true } });
  const labels = new Map(subcategories.map((s) => [`${s.category}/${s.key}`, s.label]));
  for (const p of rows) {
    const searchText = buildSearchText({
      ...p,
      subcategoryLabel: p.subcategory ? (labels.get(`${p.category}/${p.subcategory}`) ?? p.subcategory) : null,
      models: [...(p.phoneModel ? [p.phoneModel] : []), ...p.compatibleModels.map((c) => c.phoneModel)],
    });
    if (searchText !== p.searchText) await db.product.update({ where: { id: p.id }, data: { searchText } });
  }
}

