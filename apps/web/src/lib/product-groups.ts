import { use, useMemo } from "react";
import type { Category } from "@tienda-celu/contracts";
import type { CardProduct } from "@/lib/product-helpers";

/**
 * Productos para un modelo de celular y/o categorías, filtrados por la API (GET /api/productos).
 * Lo usan la home ("¿Cuál es tu celular?" y categorías) y Mi celu: piden solo lo que van a mostrar,
 * en vez de filtrar en el navegador una lista que con el catálogo real se queda corta.
 */

/** Un grupo de tarjetas: una categoría (o todo, si `category` es null) y cuántos productos hay en total. */
export type ProductGroup = { category: Category | null; total: number; items: CardProduct[] };
export type ProductGroupsResponse = { groups: ProductGroup[] };
export type ProductGroupsResult = { ok: true; groups: ProductGroup[] } | { ok: false };

/** URL de /api/productos. Sin categorías devuelve un solo grupo con todo lo del modelo. */
export function productGroupsUrl({
  modelId,
  categories = [],
  limit,
}: {
  modelId?: string | null;
  categories?: readonly Category[];
  limit: number;
}): string {
  const params = new URLSearchParams();
  if (modelId) params.set("modelo", modelId);
  for (const c of categories) params.append("categoria", c);
  params.set("limite", String(limit));
  return `/api/productos?${params}`;
}

/** Cuánto se reutiliza una respuesta en el navegador antes de volver a pedirla. */
const TTL_MS = 5 * 60_000;
const cache = new Map<string, { at: number; promise: Promise<ProductGroupsResult> }>();

/**
 * Pide los grupos una sola vez por URL (y por 5 minutos): devuelve la misma promesa a quien la pida,
 * como necesita `use()` de React. Nunca falla: si la red o el servidor fallan responde `{ ok: false }`
 * y se olvida, para poder reintentar.
 */
export function loadProductGroups(url: string): Promise<ProductGroupsResult> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = fetch(url)
    .then((res) => (res.ok ? (res.json() as Promise<ProductGroupsResponse>) : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then(
      ({ groups }): ProductGroupsResult => ({ ok: true, groups }),
      (): ProductGroupsResult => {
        cache.delete(url);
        return { ok: false };
      },
    );
  cache.set(url, { at: Date.now(), promise });
  return promise;
}

/**
 * Los grupos de esa URL, para componentes del navegador. Suspende mientras llegan: va dentro de un
 * `<Suspense>`. Mientras la URL no cambie, el componente se queda con la misma respuesta.
 */
export function useProductGroups(url: string): ProductGroupsResult {
  return use(useMemo(() => loadProductGroups(url), [url]));
}
