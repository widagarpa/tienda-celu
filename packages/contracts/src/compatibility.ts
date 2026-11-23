/**
 * (0.10.0) Regla de compatibilidad "¿Cuál es tu celular?", compartida por la API y la web.
 * La API la aplica en `GET /v1/products?phoneModelId=`; la web la usa donde filtra en el navegador
 * (home, relacionados de la ficha, mock). Un test de la API comprueba que ambas den lo mismo.
 */
import type { Category, Connector } from "./catalog.ts";

/** Categorías que, sin modelos listados, le sirven a cualquier celular. Gaming NO es universal. */
export const UNIVERSAL_CATEGORIES = ["cargadores", "audio", "accesorios"] as const satisfies readonly Category[];

export type CompatibleProduct = {
  category: Category;
  phoneModelId?: string | null;
  compatibleModelIds?: readonly string[] | null;
  connector?: Connector | null;
};

export type CompatibleModel = { id: string; connector?: Connector | null };

/**
 * ¿Le sirve este producto a ese modelo de celular?
 * - Es ese celular, o
 * - es un accesorio que lista ese modelo, o
 * - es un accesorio universal (categoría universal sin modelos listados) que no depende de un
 *   conector, o cuyo conector es el del modelo. Un cable USB-C a USB-C no le sirve a un iPhone 14.
 */
export function fitsPhoneModel(product: CompatibleProduct, model: CompatibleModel): boolean {
  if (product.phoneModelId === model.id) return true;
  const listed = product.compatibleModelIds ?? [];
  if (listed.length > 0) return listed.includes(model.id);
  if (!(UNIVERSAL_CATEGORIES as readonly Category[]).includes(product.category)) return false;
  return !product.connector || product.connector === model.connector;
}
