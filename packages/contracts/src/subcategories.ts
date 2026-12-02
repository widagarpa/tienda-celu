/**
 * (0.14.0) Subcategorías por categoría, para filtros y menú. Sin zod: lo pueden usar el panel y la
 * tienda en el navegador sin cargar los esquemas (entrada `@tienda-celu/contracts/subcategories`).
 *
 * - `key` es lo que se guarda y viaja en la API (`Product.subcategory`, filtro `?subcategory=`).
 * - `label` es el nombre visible que propuso el CATÁLOGO; el front puede mostrar otro.
 * - Agregar una subcategoría NO rompe: en las respuestas `subcategory` es un texto, no un enum.
 *
 * (0.17.0) Las subcategorías se manejan desde el panel (tabla `Subcategory`, `GET /v1/subcategories`).
 * Esta lista queda como la inicial (la migración la sembró en este orden) y de respaldo sin red: puede
 * no traer las nuevas ni los nombres cambiados. La API ya no valida contra ella.
 */
import type { Category } from "./catalog.ts";

export type Subcategory = { readonly key: string; readonly label: string };

export const SUBCATEGORIES = {
  celulares: [
    { key: "smartphones", label: "Smartphones" },
    { key: "telefonos-basicos", label: "Teléfonos básicos" },
  ],
  forros: [],
  vidrios: [],
  cargadores: [
    { key: "cargadores", label: "Cargadores" },
    { key: "cables", label: "Cables" },
    { key: "adaptadores", label: "Adaptadores" },
    { key: "power-banks", label: "Power banks" },
  ],
  audio: [
    { key: "audifonos", label: "Audífonos" },
    { key: "parlantes", label: "Parlantes" },
    { key: "asistentes-de-voz", label: "Asistentes de voz" },
  ],
  gaming: [{ key: "consolas", label: "Consolas" }],
  accesorios: [{ key: "para-ipad", label: "Para iPad" }],
  tablets: [
    { key: "ipad", label: "iPad" },
    { key: "tablets-android", label: "Tablets Android" },
  ],
  computadores: [
    { key: "macbook", label: "MacBook" },
    { key: "portatiles", label: "Portátiles" },
  ],
  relojes: [
    { key: "smartwatch", label: "Smartwatch" },
    { key: "bandas", label: "Bandas" },
  ],
  movilidad: [{ key: "scooters", label: "Scooters" }],
  otros: [
    { key: "drones", label: "Drones" },
    { key: "internet-satelital", label: "Internet satelital" },
  ],
} as const satisfies Record<Category, readonly Subcategory[]>;

/** Claves que conoce esta versión del contrato. */
export type SubcategoryKey = (typeof SUBCATEGORIES)[Category][number]["key"];

/** Los celulares que no son smartphones: ni iPhone ni Android (fuera del filtro por sistema). */
export const BASIC_PHONES_SUBCATEGORY = "telefonos-basicos" satisfies SubcategoryKey;

/**
 * Accesorios que no son para celulares: aunque su categoría sea universal y no listen modelos, no le
 * sirven a ningún celular (Apple Pencil, Magic Keyboard). Ver `fitsPhoneModel`.
 */
export const NOT_FOR_PHONES_SUBCATEGORIES = ["para-ipad"] as const satisfies readonly SubcategoryKey[];

/** ¿La subcategoría es de esa categoría? ("power-banks" sí es de cargadores; no de audio). */
export function isSubcategoryOf(category: Category, key: string): boolean {
  return SUBCATEGORIES[category].some((s) => s.key === key);
}

/** Nombre visible; si la clave es nueva para esta versión del contrato, la clave misma. */
export function subcategoryLabel(category: Category, key: string): string {
  return SUBCATEGORIES[category].find((s) => s.key === key)?.label ?? key;
}
