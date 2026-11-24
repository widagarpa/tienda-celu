/**
 * "Lo que buscan y no tenemos" (contrato 0.10.0): búsquedas de la tienda sin resultados, agrupadas
 * por palabras normalizadas + categoría + modelo (el del selector o el que escribió en la búsqueda).
 * Sin datos personales (ni IP ni cliente).
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  ProductListQuery as ProductListQuerySchema,
  SearchMissListQuery as SearchMissListQuerySchema,
  SearchMissListResponse,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { findPhoneModel, searchWords } from "./search.ts";
import { phoneModelsForSearch } from "./service.ts";

type Db = PrismaClient | Prisma.TransactionClient;
type ListQuery = z.output<typeof ProductListQuerySchema>;
type MissListQuery = z.output<typeof SearchMissListQuerySchema>;

/** Más que esto no aporta al negocio (y limita lo que un robot puede llenar). */
const MAX_WORDS = 8;
const MAX_QUERY_LENGTH = 80;

/**
 * Solo búsquedas "puras": texto, y si acaso categoría o "solo para mi celular". Con precio, marca,
 * condición, calidad, sistema o "solo disponibles", el cero puede ser por el filtro y no por falta
 * de producto.
 */
function isPureSearch(q: ListQuery): boolean {
  return (
    q.page === 1 &&
    q.brand === undefined &&
    q.quality === undefined &&
    q.condition === undefined &&
    q.os === undefined &&
    q.minPriceCop === undefined &&
    q.maxPriceCop === undefined &&
    !q.inStockOnly
  );
}

/** Registra una búsqueda que no encontró nada. Llamar solo cuando el listado dio total 0. */
export async function recordSearchMiss(db: Db, q: ListQuery): Promise<void> {
  const words = searchWords(q.q);
  if (!words.length || words.length > MAX_WORDS || !isPureSearch(q)) return;

  let phoneModelId: string | null = null;
  let queryWords = words;
  if (q.phoneModelId) {
    const model = await db.phoneModel.findFirst({
      where: { OR: [{ id: q.phoneModelId }, { slug: q.phoneModelId }] },
      select: { id: true },
    });
    if (!model) return; // un modelo inventado no es demanda real
    phoneModelId = model.id;
  } else if (words.length > 1) {
    // Si escribió el modelo, cuenta igual que buscar con el selector: "forro iphone 14" y "forro"
    // con "Mi celu: iPhone 14" son la misma fila ("forro" · iPhone 14).
    const found = findPhoneModel(words, await phoneModelsForSearch(db));
    if (found && found.rest.length > 0) {
      phoneModelId = found.model.id;
      queryWords = found.rest;
    }
  }
  const query = queryWords.join(" ");
  if (query.length > MAX_QUERY_LENGTH) return;

  const key = [query, q.category ?? "", phoneModelId ?? ""].join("|");
  const example = (q.q ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  const now = new Date();
  await db.searchMiss.upsert({
    where: { key },
    create: { key, query, example, category: q.category ?? null, phoneModelId, firstSearchedAt: now, lastSearchedAt: now },
    update: { count: { increment: 1 }, example, lastSearchedAt: now },
  });
}

/** Para el panel: las buscadas en los últimos `days` días, más buscadas primero. */
export async function listSearchMisses(db: Db, q: MissListQuery): Promise<SearchMissListResponse> {
  const since = new Date(Date.now() - q.days * 24 * 60 * 60 * 1000);
  const rows = await db.searchMiss.findMany({
    where: { lastSearchedAt: { gte: since } },
    orderBy: [{ count: "desc" }, { lastSearchedAt: "desc" }],
    take: q.limit,
  });
  const ids = [...new Set(rows.flatMap((r) => (r.phoneModelId ? [r.phoneModelId] : [])))];
  const models = ids.length ? await db.phoneModel.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const nameOf = new Map(models.map((m) => [m.id, m.name]));
  return {
    items: rows.map((r) => ({
      query: r.query,
      example: r.example,
      category: r.category ?? undefined,
      phoneModelId: r.phoneModelId ?? undefined,
      phoneModelName: r.phoneModelId ? nameOf.get(r.phoneModelId) : undefined,
      count: r.count,
      firstSearchedAt: r.firstSearchedAt.toISOString(),
      lastSearchedAt: r.lastSearchedAt.toISOString(),
    })),
  };
}
