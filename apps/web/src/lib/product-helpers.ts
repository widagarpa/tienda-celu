import type { Product, ProductSummary, Variant } from "@tienda-celu/contracts";

/** Datos que necesita una tarjeta de producto (resumen + compatibilidad + variante por defecto). */
// Desde el contrato 0.2.0 ProductSummary trae phoneModelId/compatibleModelIds opcionales;
// la tarjeta los exige siempre (null / [] cuando no aplican), por eso se redefinen aquí.
export type CardProduct = Omit<ProductSummary, "phoneModelId" | "compatibleModelIds"> & {
  /** "Reacondicionado · Grado A · 89 % batería", o null. */
  conditionText: string | null;
  phoneModelId: string | null;
  compatibleModelIds: string[];
  /** Variante que agrega el botón "+" de la tarjeta (la más barata con stock). */
  defaultVariantId: string | null;
};

/** La variante más barata con stock; si no hay stock, null. */
export function defaultVariant(p: Product): Variant | null {
  const inStock = p.variants.filter((v) => v.stock > 0);
  if (inStock.length === 0) return null;
  return inStock.reduce((a, b) => (b.priceCop < a.priceCop ? b : a));
}

export function toSummary(p: Product): ProductSummary {
  const minPriceCop = Math.min(...p.variants.map((v) => v.priceCop));
  const cheapest = p.variants.find((v) => v.priceCop === minPriceCop);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    brand: p.brand,
    quality: p.quality,
    imageUrl: p.images[0]!.url,
    minPriceCop,
    compareAtPriceCop: cheapest?.compareAtPriceCop,
    inStock: p.variants.some((v) => v.stock > 0),
    conditions: [...new Set(p.variants.map((v) => v.condition.type))],
    isFeatured: p.isFeatured,
  };
}

export function toCard(p: Product): CardProduct {
  return {
    ...toSummary(p),
    conditionText: conditionLabel(p),
    phoneModelId: p.phoneModelId ?? null,
    compatibleModelIds: p.compatibleModelIds,
    defaultVariantId: defaultVariant(p)?.id ?? null,
  };
}

/**
 * Texto corto de condición para tarjetas.
 * - Una unidad:    "Reacondicionado · Grado A · 89 % batería"
 * - Varias:        "Reacondicionado · Grado A y B" (el detalle va en la ficha)
 * Así el texto nunca contradice el precio "desde".
 */
export function conditionLabel(p: Product): string | null {
  const refurbished = p.variants.flatMap((v) => (v.condition.type === "reacondicionado" ? [v.condition] : []));
  if (refurbished.length === 0) return null;
  if (refurbished.length === 1) {
    const c = refurbished[0]!;
    return `Reacondicionado · Grado ${c.grade} · ${c.batteryHealth} % batería`;
  }
  const grades = [...new Set(refurbished.map((c) => c.grade))].sort();
  const list = grades.length === 1 ? grades[0] : `${grades.slice(0, -1).join(", ")} y ${grades.at(-1)}`;
  return `Reacondicionado · Grado ${list}`;
}

/** Qué significa cada grado, en palabras del cliente. */
export const gradeInfo = {
  A: "Como nuevo: sin rayones visibles.",
  B: "Muy bueno: marcas leves de uso que no afectan el funcionamiento.",
  C: "Bueno: marcas de uso visibles, funciona perfecto. El mejor precio.",
} as const;
