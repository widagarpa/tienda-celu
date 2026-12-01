import "server-only";
import { Category, ConditionType, OperatingSystem, ProductSort, Quality } from "@tienda-celu/contracts";
import { isSubcategoryOf } from "@tienda-celu/contracts/subcategories";
import type { SearchState } from "./search-params";

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const int = (v: string | undefined) => {
  const n = v ? Number.parseInt(v.replace(/\D/g, ""), 10) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** URL → estado. Valores inválidos se ignoran en silencio (un link viejo nunca rompe la página). */
export function parseSearchParams(raw: RawParams): SearchState {
  const pick = <T,>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T } }, v?: string) => {
    const r = schema.safeParse(v);
    return r.success ? r.data : undefined;
  };
  const categoria = pick(Category, first(raw.categoria));
  const subcategoria = first(raw.subcategoria);
  return {
    q: first(raw.q)?.slice(0, 100),
    categoria,
    // Solo si es de la categoría elegida ("power-banks" con cargadores).
    subcategoria: categoria && subcategoria && isSubcategoryOf(categoria, subcategoria) ? subcategoria : undefined,
    marca: first(raw.marca),
    condicion: pick(ConditionType, first(raw.condicion)),
    sistema: pick(OperatingSystem, first(raw.sistema)),
    calidad: pick(Quality, first(raw.calidad)),
    min: int(first(raw.min)),
    max: int(first(raw.max)),
    disponible: first(raw.disponible) === "1" || undefined,
    orden: pick(ProductSort, first(raw.orden)),
    modelo: first(raw.modelo),
    pagina: int(first(raw.pagina)) || undefined,
  };
}
