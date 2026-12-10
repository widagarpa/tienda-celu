import type { Category } from "@tienda-celu/contracts";
import { listProducts, toCatalogItems } from "@/lib/api";
import type { CatalogItem } from "@/lib/product-helpers";

/** Accesorios para un celular, en este orden: primero lo que lo protege. Gaming no va. */
export const ACCESSORY_ORDER: Category[] = ["forros", "vidrios", "cargadores", "audio", "accesorios"];
export const PROTECTION: Category[] = ["forros", "vidrios"];

/** Uno de cada categoría (en el orden de ACCESSORY_ORDER) antes de repetir: estuche, vidrio, cargador… */
export function oneOfEach(items: CatalogItem[]): CatalogItem[] {
  const queues = ACCESSORY_ORDER.map((c) => items.filter((p) => p.category === c));
  const out: CatalogItem[] = [];
  for (let round = 0; queues.some((q) => q.length > round); round++) {
    for (const q of queues) if (q[round]) out.push(q[round]);
  }
  return out;
}

/**
 * Accesorios disponibles para un modelo de celular, uno de cada categoría antes de repetir. Primero lo
 * hecho para ese modelo y lo universal de su marca o genérico; lo de otras marcas solo si no alcanza
 * (un cargador de MacBook le sirve a un Galaxy, pero no es lo que conviene ofrecer).
 * Lo usan la ficha del celular y las sugerencias del carrito y el checkout.
 */
export async function accessoriesForModel(modelId: string, brand: string): Promise<CatalogItem[]> {
  const page = await listProducts({
    phoneModelId: modelId,
    inStockOnly: true,
    pageSize: 60,
  });
  const candidates = (await toCatalogItems(page.items)).filter((p) => ACCESSORY_ORDER.includes(p.category));
  const fit = (p: CatalogItem) => (p.compatibleModelIds.includes(modelId) ? 0 : p.brand === brand || p.brand === "Genérico" ? 1 : 2);
  const fitting = candidates.filter((p) => fit(p) < 2).sort((a, b) => fit(a) - fit(b));
  return [...oneOfEach(fitting), ...oneOfEach(candidates.filter((p) => fit(p) === 2))];
}
