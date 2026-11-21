import { PhoneModel, Product, type ProductSummary } from "@tienda-cel/contracts";
import { phoneModels as rawModels, products as rawProducts } from "@tienda-cel/contracts/fixtures";
import { isCompatible } from "./compat";

/**
 * Fuente de datos provisional: fixtures del contrato, validados con zod.
 * Se reemplaza por el cliente de la API (con MSW en desarrollo) en WEB-04.
 */
export const phoneModels = rawModels.map((m) => PhoneModel.parse(m));
export const products = rawProducts.map((p) => Product.parse(p));

export function toSummary(p: Product): ProductSummary {
  const prices = p.variants.map((v) => v.priceCop);
  const minPriceCop = Math.min(...prices);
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

export function compatibleWith(phoneModelId: string): Product[] {
  return products.filter((p) => isCompatible(p, phoneModelId));
}

/** Texto corto de condición para tarjetas: "Reacondicionado · Grado A · 89 % batería". */
export function conditionLabel(p: Product): string | null {
  const v = p.variants.find((x) => x.condition.type === "reacondicionado");
  if (!v || v.condition.type !== "reacondicionado") return null;
  return `Reacondicionado · Grado ${v.condition.grade} · ${v.condition.batteryHealth} % batería`;
}
