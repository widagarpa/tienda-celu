/**
 * "Lo que buscan y no tenemos" (contrato 0.10.0): búsquedas de la tienda sin resultados, agrupadas
 * por palabras normalizadas + categoría + modelo. Sin datos personales (ni IP ni cliente).
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  ProductListQuery as ProductListQuerySchema,
  SearchMissListQuery as SearchMissListQuerySchema,
  SearchMissListResponse,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { searchWords } from "./search.ts";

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
  const query = words.join(" ");
  if (!words.length || words.length > MAX_WORDS || query.length > MAX_QUERY_LENGTH || !isPureSearch(q)) return;

  let phoneModelId: string | null = null;
  if (q.phoneModelId) {
    const model = await db.phoneModel.findFirst({
      where: { OR: [{ id: q.phoneModelId }, { slug: q.phoneModelId }] },
      select: { id: true },
    });
    if (!model) return; // un modelo inventado no es demanda real
    phoneModelId = model.id;
  }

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
