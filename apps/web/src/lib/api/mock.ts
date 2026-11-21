import "server-only";
import {
  PhoneModel,
  Product,
  type CartQuote,
  type CartQuoteRequest,
  type PhoneModelListResponse,
  type ProductListQuery,
  type ProductListResponse,
  ProductListQuery as ProductListQuerySchema,
} from "@tienda-cel/contracts";
import { phoneModels as rawModels, products as rawProducts } from "@tienda-cel/contracts/fixtures";
import { isCompatible } from "@/lib/compat";
import { toSummary } from "@/lib/product-helpers";
import { shippingFor } from "./shipping";

/**
 * Implementación en memoria del contrato, sobre los fixtures.
 * Imita lo que hará apps/api para que el front pueda avanzar sin back.
 */
const models = rawModels.map((m) => PhoneModel.parse(m));
const products = rawProducts.map((p) => Product.parse(p));

export async function listPhoneModels(): Promise<PhoneModelListResponse> {
  return { items: models };
}

export async function listProducts(query: ProductListQuery = {}): Promise<ProductListResponse> {
  const q = ProductListQuerySchema.parse(query);
  const text = q.q?.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  let items = products.filter((p) => {
    if (q.category && p.category !== q.category) return false;
    if (q.brand && p.brand.toLowerCase() !== q.brand.toLowerCase()) return false;
    if (q.quality && p.quality !== q.quality) return false;
    if (q.condition && !p.variants.some((v) => v.condition.type === q.condition)) return false;
    if (q.phoneModelId && !isCompatible(p, q.phoneModelId)) return false;
    if (q.inStockOnly && !p.variants.some((v) => v.stock > 0)) return false;
    const min = Math.min(...p.variants.map((v) => v.priceCop));
    if (q.minPriceCop !== undefined && min < q.minPriceCop) return false;
    if (q.maxPriceCop !== undefined && min > q.maxPriceCop) return false;
    if (text) {
      const haystack = [p.name, p.brand, p.category, ...p.tags, p.description]
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
      if (!text.split(/\s+/).every((w) => haystack.includes(w))) return false;
    }
    return true;
  });

  const price = (p: Product) => Math.min(...p.variants.map((v) => v.priceCop));
  if (q.sort === "precio_asc") items = items.toSorted((a, b) => price(a) - price(b));
  if (q.sort === "precio_desc") items = items.toSorted((a, b) => price(b) - price(a));
  if (q.sort === "recientes") items = items.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (q.sort === "relevancia") items = items.toSorted((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

  const start = (q.page - 1) * q.pageSize;
  return {
    items: items.slice(start, start + q.pageSize).map(toSummary),
    page: q.page,
    pageSize: q.pageSize,
    total: items.length,
  };
}

/** Productos completos (para tarjetas con compatibilidad). No existe en la API pública: solo mocks. */
export async function listFullProducts(): Promise<Product[]> {
  return products;
}

export async function getProduct(slug: string): Promise<Product | null> {
  return products.find((p) => p.slug === slug) ?? null;
}

export async function getPhoneModel(slug: string): Promise<PhoneModel | null> {
  return models.find((m) => m.slug === slug) ?? null;
}

export async function quoteCart(req: CartQuoteRequest): Promise<CartQuote> {
  const warnings: string[] = [];
  const lines: CartQuote["lines"] = [];

  for (const item of req.items) {
    const product = products.find((p) => p.variants.some((v) => v.id === item.variantId));
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (!product || !variant) {
      warnings.push("Un producto de tu carrito ya no está disponible y lo quitamos.");
      continue;
    }
    if (variant.stock === 0) warnings.push(`${product.name} (${variant.label}) se agotó.`);
    else if (item.quantity > variant.stock)
      warnings.push(`Solo quedan ${variant.stock} de ${product.name} (${variant.label}).`);
    lines.push({
      variantId: variant.id,
      productName: product.name,
      variantLabel: variant.label,
      imageUrl: (variant.images[0] ?? product.images[0]!).url,
      unitPriceCop: variant.priceCop,
      quantity: item.quantity,
      available: variant.stock,
      lineTotalCop: variant.priceCop * item.quantity,
    });
  }

  const subtotalCop = lines.reduce((s, l) => s + l.lineTotalCop, 0);
  if (req.couponCode) warnings.push("Los cupones llegan pronto.");
  const shippingCop = lines.length ? shippingFor(subtotalCop) : 0;
  return { lines, subtotalCop, shippingCop, discountCop: 0, totalCop: subtotalCop + shippingCop, warnings };
}
