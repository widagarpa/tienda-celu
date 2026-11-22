import { Category, ConditionType, OperatingSystem, ProductSort, Quality } from "@tienda-celu/contracts";

/**
 * Filtros de /buscar en la URL, con nombres en español para que los links
 * compartidos por WhatsApp se entiendan: /buscar?q=forro&modelo=iphone-13&orden=precio_asc
 */
export type SearchState = {
  q?: string;
  categoria?: Category;
  marca?: string;
  condicion?: ConditionType;
  /** "ios" (iPhone) o "android" (0.3.0) */
  sistema?: OperatingSystem;
  calidad?: Quality;
  min?: number;
  max?: number;
  disponible?: boolean;
  orden?: ProductSort;
  /** slug del modelo de celular, ej. "iphone-13" */
  modelo?: string;
  pagina?: number;
};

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
  return {
    q: first(raw.q)?.slice(0, 100),
    categoria: pick(Category, first(raw.categoria)),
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

/** Estado → "/buscar?…". `patch` cambia algunos filtros; un valor undefined lo quita. */
export function searchHref(state: SearchState, patch: Partial<SearchState> = {}): string {
  const next = { ...state, ...patch };
  // Cambiar cualquier filtro vuelve a la página 1.
  if (!("pagina" in patch)) delete next.pagina;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    if (k === "orden" && v === "relevancia") continue;
    if (k === "pagina" && v === 1) continue;
    params.set(k, v === true ? "1" : String(v));
  }
  const qs = params.toString();
  return qs ? `/buscar?${qs}` : "/buscar";
}

/** ¿Hay algún filtro aparte del texto y el orden? */
export function hasFilters(s: SearchState): boolean {
  return !!(s.categoria || s.sistema || s.marca || s.condicion || s.calidad || s.min !== undefined || s.max !== undefined || s.disponible || s.modelo);
}

/** Rangos de precio predefinidos (más fáciles en el celular que escribir números). */
export const priceRanges: { label: string; min?: number; max?: number }[] = [
  { label: "Hasta $50.000", max: 50_000 },
  { label: "$50.000 – $300.000", min: 50_000, max: 300_000 },
  { label: "$300.000 – $1.000.000", min: 300_000, max: 1_000_000 },
  { label: "Más de $1.000.000", min: 1_000_000 },
];

export const sortLabels: Record<ProductSort, string> = {
  relevancia: "Más relevantes",
  precio_asc: "Menor precio",
  precio_desc: "Mayor precio",
  recientes: "Más nuevos",
};
