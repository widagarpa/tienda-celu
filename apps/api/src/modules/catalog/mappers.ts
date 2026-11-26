import type { Prisma } from "@prisma/client";
import type {
  AdminProduct,
  AdminVariant,
  Condition,
  PhoneModel,
  Product,
  ProductSummary,
  Variant,
  VariantSummary,
} from "@tienda-celu/contracts";

/** Lo que se carga de un producto para la tienda pública: solo variantes activas. */
export const publicProductInclude = {
  images: { orderBy: [{ position: "asc" }, { id: "asc" }] },
  variants: { where: { isActive: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
  compatibleModels: { select: { phoneModelId: true } },
} satisfies Prisma.ProductInclude;

/** Vista admin: todas las variantes, incluidas las inactivas. */
export const adminProductInclude = {
  ...publicProductInclude,
  variants: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof publicProductInclude }>;
type VariantRow = ProductRow["variants"][number];
type ImageRow = ProductRow["images"][number];
type PhoneModelRow = Prisma.PhoneModelGetPayload<object>;

const image = (i: ImageRow) => ({ url: i.url, alt: i.alt });

export function toCondition(v: Pick<VariantRow, "conditionType" | "grade" | "batteryHealth">): Condition {
  if (v.conditionType === "reacondicionado") {
    return { type: "reacondicionado", grade: v.grade ?? "B", batteryHealth: v.batteryHealth ?? 0 };
  }
  return { type: "nuevo" };
}

function attributes(json: Prisma.JsonValue): Record<string, string> {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, String(v)]));
}

function toVariant(v: VariantRow, images: ImageRow[]): Variant {
  return {
    id: v.id,
    sku: v.sku,
    label: v.label,
    attributes: attributes(v.attributes),
    priceCop: v.priceCop,
    compareAtPriceCop: v.compareAtPriceCop ?? undefined,
    stock: v.stock,
    condition: toCondition(v),
    images: images.filter((i) => i.variantId === v.id).map(image),
  };
}

export function toProduct(p: ProductRow): Product {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    category: p.category,
    subcategory: p.subcategory ?? undefined,
    brand: p.brand,
    quality: p.quality ?? undefined,
    phoneModelId: p.phoneModelId ?? undefined,
    compatibleModelIds: p.compatibleModels.map((c) => c.phoneModelId),
    connector: p.connector ?? undefined,
    warrantyMonths: p.warrantyMonths,
    images: productImages(p.images),
    variants: p.variants.map((v) => toVariant(v, p.images)),
    tags: p.tags,
    isFeatured: p.isFeatured,
    createdAt: p.createdAt.toISOString(),
  };
}

/** Fotos generales del producto; si solo hay fotos de variantes, usa esas. */
function productImages(images: ImageRow[]) {
  const general = images.filter((i) => i.variantId === null);
  const list = (general.length ? general : images).map(image);
  return list.length ? list : [PLACEHOLDER_IMAGE];
}

/** Por si un producto queda sin fotos: el contrato exige al menos una. */
const PLACEHOLDER_IMAGE = { url: "https://placehold.co/800x800/png?text=Tienda+Cel", alt: "Sin foto" };

export function isLowStock(v: { stock: number; lowStockThreshold: number; isActive: boolean }): boolean {
  return v.isActive && v.stock <= v.lowStockThreshold;
}

export function toAdminProduct(p: ProductRow): AdminProduct {
  const base = toProduct(p);
  return {
    ...base,
    variants: p.variants.map(
      (v): AdminVariant => ({
        ...toVariant(v, p.images),
        imei: v.imei ?? undefined,
        serial: v.serial ?? undefined,
        lowStockThreshold: v.lowStockThreshold,
        isLowStock: isLowStock(v),
        isActive: v.isActive,
      }),
    ),
    isActive: p.isActive,
    updatedAt: p.updatedAt.toISOString(),
  };
}

/** Variante liviana (contrato 0.9.0): lo que la tarjeta y la retoma necesitan sin pedir el detalle. */
function toVariantSummary(v: VariantRow): VariantSummary {
  return {
    id: v.id,
    label: v.label,
    priceCop: v.priceCop,
    compareAtPriceCop: v.compareAtPriceCop ?? undefined,
    stock: v.stock,
    condition: toCondition(v),
  };
}

/**
 * Resumen para tarjetas: precio "desde" = variante más barata (activa).
 * Todo sale de las filas de `publicProductInclude` (la misma consulta del listado): sin N+1.
 */
export function toSummary(p: ProductRow): ProductSummary {
  const variants = p.variants;
  const minPriceCop = Math.min(...variants.map((v) => v.priceCop));
  const cheapest = variants.find((v) => v.priceCop === minPriceCop);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    subcategory: p.subcategory ?? undefined,
    brand: p.brand,
    quality: p.quality ?? undefined,
    imageUrl: productImages(p.images)[0]!.url,
    minPriceCop,
    compareAtPriceCop: cheapest?.compareAtPriceCop ?? undefined,
    inStock: variants.some((v) => v.stock > 0),
    conditions: [...new Set(variants.map((v) => v.conditionType))],
    isFeatured: p.isFeatured,
    phoneModelId: p.phoneModelId ?? undefined,
    compatibleModelIds: p.compatibleModels.map((c) => c.phoneModelId),
    connector: p.connector ?? undefined,
    variants: variants.map(toVariantSummary),
  };
}

/** Apple → ios; el resto de marcas que vendemos son Android. */
export function osFromBrand(brand: string): "ios" | "android" {
  return brand.trim().toLowerCase() === "apple" ? "ios" : "android";
}

export function toPhoneModel(m: PhoneModelRow): PhoneModel {
  return {
    id: m.id,
    slug: m.slug,
    brand: m.brand,
    name: m.name,
    aliases: m.aliases,
    releaseYear: m.releaseYear ?? undefined,
    os: m.os ?? osFromBrand(m.brand),
    connector: m.connector ?? undefined,
  };
}
