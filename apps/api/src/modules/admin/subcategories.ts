/** (0.17.0) Subcategorías en el panel: el admin las crea, renombra, ordena, desactiva y borra. */
import type { Prisma, PrismaClient, Subcategory } from "@prisma/client";
import type {
  AdminSubcategory,
  AdminSubcategoryCreate as CreateSchema,
  AdminSubcategoryOrder as OrderSchema,
  AdminSubcategoryUpdate as UpdateSchema,
  Category,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { badRequest, conflict, notFound } from "../../errors.ts";
import { normalize, slugify } from "../../lib/text.ts";
import { reindexProducts } from "../catalog/service.ts";

type CreateInput = z.output<typeof CreateSchema>;
type UpdateInput = z.output<typeof UpdateSchema>;
type OrderInput = z.output<typeof OrderSchema>;
type Db = PrismaClient | Prisma.TransactionClient;

const ORDER = [{ category: "asc" }, { position: "asc" }, { label: "asc" }] as const;

const toItem = (s: Subcategory, productCount: number): AdminSubcategory => ({
  id: s.id,
  category: s.category,
  key: s.key,
  label: s.label,
  position: s.position,
  isActive: s.isActive,
  productCount,
});

/** Productos (activos o no) por categoría y clave. */
async function productCounts(db: Db): Promise<Map<string, number>> {
  const rows = await db.product.groupBy({ by: ["category", "subcategory"], where: { subcategory: { not: null } }, _count: { _all: true } });
  return new Map(rows.map((r) => [`${r.category}/${r.subcategory}`, r._count._all]));
}

export async function listAdminSubcategories(db: PrismaClient): Promise<AdminSubcategory[]> {
  const [rows, counts] = await Promise.all([db.subcategory.findMany({ orderBy: [...ORDER] }), productCounts(db)]);
  return rows.map((s) => toItem(s, counts.get(`${s.category}/${s.key}`) ?? 0));
}

async function countProducts(db: Db, s: Pick<Subcategory, "category" | "key">): Promise<number> {
  return db.product.count({ where: { category: s.category, subcategory: s.key } });
}

/** 409 si otra subcategoría de la categoría ya se llama así (sin importar mayúsculas ni tildes). */
async function assertLabelFree(db: Db, category: Category, label: string, exceptId?: string): Promise<void> {
  const same = (await db.subcategory.findMany({ where: { category }, select: { id: true, label: true } })).find(
    (s) => s.id !== exceptId && normalize(s.label.trim()) === normalize(label),
  );
  if (same) throw conflict(`Ya existe la subcategoría "${same.label}" en ${category}.`, { field: "label" });
}

export async function createSubcategory(db: PrismaClient, input: CreateInput): Promise<AdminSubcategory> {
  const base = slugify(input.label).slice(0, 40).replace(/-+$/, "");
  if (!base) throw badRequest("El nombre necesita al menos una letra o un número.", { field: "label" });
  return db.$transaction(async (tx) => {
    await assertLabelFree(tx, input.category, input.label);
    // La clave de una renombrada no cambia: "cables" puede seguir ocupada aunque ya se llame "Cables USB".
    const taken = new Set((await tx.subcategory.findMany({ where: { category: input.category }, select: { key: true } })).map((s) => s.key));
    let key = base;
    for (let n = 2; taken.has(key); n++) key = `${base.slice(0, 36)}-${n}`;
    const last = await tx.subcategory.aggregate({ where: { category: input.category }, _max: { position: true } });
    const row = await tx.subcategory.create({
      data: { category: input.category, key, label: input.label, position: (last._max.position ?? -1) + 1 },
    });
    // Productos que ya tenían esa clave (una borrada y vuelta a crear) se reindexan con el nombre nuevo.
    await reindexSubcategory(tx, row);
    return toItem(row, await countProducts(tx, row));
  });
}

/** La búsqueda guarda el nombre de la subcategoría en Product.searchText. */
async function reindexSubcategory(db: Db, s: Pick<Subcategory, "category" | "key">): Promise<void> {
  const products = await db.product.findMany({ where: { category: s.category, subcategory: s.key }, select: { id: true } });
  await reindexProducts(db, products.map((p) => p.id));
}

export async function updateSubcategory(db: PrismaClient, id: string, input: UpdateInput): Promise<AdminSubcategory> {
  return db.$transaction(async (tx) => {
    const current = await tx.subcategory.findUnique({ where: { id } });
    if (!current) throw notFound("No existe esa subcategoría.");
    if (input.label !== undefined) await assertLabelFree(tx, current.category, input.label, id);
    const row = await tx.subcategory.update({ where: { id }, data: input });
    if (row.label !== current.label) await reindexSubcategory(tx, row);
    return toItem(row, await countProducts(tx, row));
  });
}

export async function deleteSubcategory(db: PrismaClient, id: string): Promise<void> {
  const current = await db.subcategory.findUnique({ where: { id } });
  if (!current) throw notFound("No existe esa subcategoría.");
  const used = await countProducts(db, current);
  if (used > 0) {
    throw conflict(`"${current.label}" la usan ${used} producto(s): desactívala en vez de borrarla.`, { field: "id", productCount: used });
  }
  await db.subcategory.delete({ where: { id } });
}

/** `ids` = todas las subcategorías de la categoría, en el orden nuevo. */
export async function reorderSubcategories(db: PrismaClient, input: OrderInput): Promise<AdminSubcategory[]> {
  await db.$transaction(async (tx) => {
    const ids = (await tx.subcategory.findMany({ where: { category: input.category }, select: { id: true } })).map((s) => s.id);
    const wanted = new Set(input.ids);
    if (wanted.size !== input.ids.length || wanted.size !== ids.length || !ids.every((x) => wanted.has(x))) {
      throw badRequest(`Manda todas las subcategorías de ${input.category}, cada una una vez.`, { field: "ids" });
    }
    for (const [position, sid] of input.ids.entries()) await tx.subcategory.update({ where: { id: sid }, data: { position } });
  });
  return listAdminSubcategories(db);
}
