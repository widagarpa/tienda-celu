import type { Category } from "@tienda-celu/contracts";

/** Categorías que, sin modelos listados, sirven para cualquier celular (cargador USB-C, audífonos...). */
const UNIVERSAL_CATEGORIES: ReadonlySet<Category> = new Set(["cargadores", "audio", "accesorios"]);

/**
 * ¿Le sirve este producto a ese modelo de celular?
 * - Es ese celular, o
 * - es un accesorio que lista ese modelo, o
 * - es un accesorio universal (categoría universal sin modelos listados).
 * Gaming no es universal: un control de PS5 no "le sirve" a un iPhone.
 */
export function isCompatible(
  p: { category: Category; phoneModelId?: string | null; compatibleModelIds: string[] },
  phoneModelId: string,
): boolean {
  return (
    p.phoneModelId === phoneModelId ||
    p.compatibleModelIds.includes(phoneModelId) ||
    (UNIVERSAL_CATEGORIES.has(p.category) && p.compatibleModelIds.length === 0)
  );
}
