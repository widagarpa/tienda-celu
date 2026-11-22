import type { MetadataRoute } from "next";
import type { ProductSummary } from "@tienda-celu/contracts";
import { policyPages } from "@/components/legal/policy";
import { listProducts } from "@/lib/api";
import { categoryOrder } from "@/lib/categories";
import { absoluteUrl } from "@/lib/site";

/** /sitemap.xml para Google Search Console: páginas públicas, categorías y todos los productos. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products: ProductSummary[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await listProducts({ page, pageSize: 60 });
    products.push(...r.items);
    if (page * r.pageSize >= r.total) break;
  }

  return [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/buscar"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/buscar?condicion=reacondicionado"), changeFrequency: "daily", priority: 0.8 },
    ...categoryOrder.map((c) => ({ url: absoluteUrl(`/buscar?categoria=${c}`), changeFrequency: "daily" as const, priority: 0.7 })),
    { url: absoluteUrl("/retoma"), changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/mi-celu"), changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/pedido"), changeFrequency: "monthly", priority: 0.3 },
    ...policyPages.map((p) => ({ url: absoluteUrl(p.href), changeFrequency: "monthly" as const, priority: 0.3 })),
    ...products.map((p) => ({ url: absoluteUrl(`/p/${p.slug}`), changeFrequency: "daily" as const, priority: p.isFeatured ? 0.9 : 0.8 })),
  ];
}
