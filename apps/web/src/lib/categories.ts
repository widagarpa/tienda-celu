import {
  BatteryCharging,
  Bike,
  Gamepad2,
  Headphones,
  Laptop,
  Layers,
  Plug,
  Smartphone,
  SmartphoneNfc,
  Sparkles,
  Tablet,
  Watch,
  type LucideIcon,
} from "lucide-react";
import type { Category, SubcategoryItem } from "@tienda-celu/contracts";
import { subcategoryLabel } from "@tienda-celu/contracts/subcategories";

/**
 * Categorías que la web sabe mostrar: las del contrato más las que suma el 0.14.0 (tablets,
 * computadores, relojes, movilidad y otros). Así compila con el contrato 0.13.0 y con el 0.14.0.
 * Lo que se ofrece nunca sale solo de esta lista: en la tienda, de las categorías que tienen
 * productos (`categoriesIn`); en el panel, de las que acepta el contrato (lib/contract-categories.ts).
 */
export type AnyCategory = Category | "tablets" | "computadores" | "relojes" | "movilidad" | "otros";

/** Etiquetas visibles con el lenguaje que usa la gente (ver docs/PALABRAS-CLAVE.md). */
export const categoryMeta: Record<AnyCategory, { label: string; icon: LucideIcon }> = {
  celulares: { label: "Celulares", icon: Smartphone },
  forros: { label: "Estuches", icon: SmartphoneNfc },
  vidrios: { label: "Vidrio templado", icon: Layers },
  cargadores: { label: "Cargadores", icon: BatteryCharging },
  audio: { label: "Audio", icon: Headphones },
  gaming: { label: "Gaming", icon: Gamepad2 },
  accesorios: { label: "Accesorios", icon: Plug },
  // Contrato 0.14.0 (nombres del CATÁLOGO)
  tablets: { label: "Tablets", icon: Tablet },
  computadores: { label: "Computadores", icon: Laptop },
  relojes: { label: "Relojes y bandas", icon: Watch },
  movilidad: { label: "Movilidad eléctrica", icon: Bike },
  otros: { label: "Más tecnología", icon: Sparkles },
};

/** Orden en la tienda y el panel: lo que más se busca primero. */
export const categoryOrder: AnyCategory[] = [
  "celulares",
  "forros",
  "vidrios",
  "cargadores",
  "gaming",
  "audio",
  "accesorios",
  "tablets",
  "relojes",
  "computadores",
  "movilidad",
  "otros",
];

/** Las categorías (en el orden de la tienda) que tienen al menos un producto de la lista. */
export function categoriesIn(items: readonly { category: Category }[]): Category[] {
  return categoryOrder.filter((c): c is Category => items.some((p) => p.category === c));
}

export const qualityLabel = { original: "Original", aaa: "AAA", generico: "Genérico" } as const;

/** (0.17.0) Nombre visible de una subcategoría: el del panel; si no está (desactivada), el del contrato o la clave. */
export function subcategoryName(list: readonly SubcategoryItem[], category: Category, key: string): string {
  return list.find((s) => s.category === category && s.key === key)?.label ?? subcategoryLabel(category, key);
}
