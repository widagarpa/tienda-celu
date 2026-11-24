import type { Condition, Connector, Product, ProductSummary, Variant, VariantSummary } from "@tienda-celu/contracts";

/**
 * Producto del catálogo para tarjetas y filtros: el resumen de `GET /v1/products` con sus variantes
 * livianas (contrato 0.9.0). Con esto las tarjetas salen de una sola llamada a la API.
 */
export type CatalogItem = ProductSummary & { variants: VariantSummary[]; compatibleModelIds: string[] };

/** Datos que necesita una tarjeta de producto (resumen + compatibilidad + variante por defecto). */
// La tarjeta exige phoneModelId / compatibleModelIds / connector siempre (null o [] cuando no aplican)
// y no lleva las variantes: viaja al navegador en cada tarjeta.
export type CardProduct = Omit<ProductSummary, "phoneModelId" | "compatibleModelIds" | "connector" | "variants"> & {
  /** "Reacondicionado · Grado A · 89 % batería", o null. */
  conditionText: string | null;
  phoneModelId: string | null;
  compatibleModelIds: string[];
  /** (0.10.0) Conector del accesorio, para la regla de compatibilidad (fitsPhoneModel). */
  connector: Connector | null;
  /** Variante que agrega el botón "+" de la tarjeta (la más barata con stock). */
  defaultVariantId: string | null;
};

/** La variante más barata con stock; si no hay stock, null. Sirve con variantes completas o livianas. */
export function defaultVariant<V extends { priceCop: number; stock: number }>(p: { variants: V[] }): V | null {
  const inStock = p.variants.filter((v) => v.stock > 0);
  if (inStock.length === 0) return null;
  return inStock.reduce((a, b) => (b.priceCop < a.priceCop ? b : a));
}

export function toVariantSummary(v: Variant): VariantSummary {
  return { id: v.id, label: v.label, priceCop: v.priceCop, compareAtPriceCop: v.compareAtPriceCop, stock: v.stock, condition: v.condition };
}

/** Producto completo → resumen, como lo arma la API (el mock lo usa en sus listados). */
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
    phoneModelId: p.phoneModelId,
    compatibleModelIds: p.compatibleModelIds,
    connector: p.connector,
    variants: p.variants.map(toVariantSummary),
  };
}

/** Producto completo → producto del catálogo (mock, o API anterior a 0.9.0 sin variantes en el resumen). */
export function toCatalogItem(p: Product): CatalogItem {
  return { ...toSummary(p), variants: p.variants.map(toVariantSummary), compatibleModelIds: p.compatibleModelIds };
}

export function toCard(item: CatalogItem): CardProduct {
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    category: item.category,
    brand: item.brand,
    quality: item.quality,
    imageUrl: item.imageUrl,
    minPriceCop: item.minPriceCop,
    compareAtPriceCop: item.compareAtPriceCop,
    inStock: item.inStock,
    conditions: item.conditions,
    isFeatured: item.isFeatured,
    conditionText: conditionLabel(item),
    phoneModelId: item.phoneModelId ?? null,
    compatibleModelIds: item.compatibleModelIds,
    connector: item.connector ?? null,
    defaultVariantId: defaultVariant(item)?.id ?? null,
  };
}

/**
 * Texto corto de condición para tarjetas.
 * - Una unidad:    "Reacondicionado · Grado A · 89 % batería"
 * - Varias:        "Reacondicionado · Grado A y B" (el detalle va en la ficha)
 * Así el texto nunca contradice el precio "desde".
 */
export function conditionLabel(p: { variants: Array<{ condition: Condition }> }): string | null {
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
