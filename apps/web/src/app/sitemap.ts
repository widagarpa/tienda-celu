import type { MetadataRoute } from "next";
import { policyPages } from "@/components/legal/policy";
import { listAllProducts } from "@/lib/api";
import { categoriesIn } from "@/lib/categories";
import { absoluteUrl } from "@/lib/site";

/** /sitemap.xml para Google Search Console: páginas públicas, categorías y todos los productos. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await listAllProducts();

  return [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/buscar"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/buscar?condicion=reacondicionado"), changeFrequency: "daily", priority: 0.8 },
    // Solo las categorías con productos: una página de categoría vacía no le sirve a Google.
    ...categoriesIn(products).map((c) => ({ url: absoluteUrl(`/buscar?categoria=${c}`), changeFrequency: "daily" as const, priority: 0.7 })),
    { url: absoluteUrl("/retoma"), changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/mi-celu"), changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/pedido"), changeFrequency: "monthly", priority: 0.3 },
    ...policyPages.map((p) => ({ url: absoluteUrl(p.href), changeFrequency: "monthly" as const, priority: 0.3 })),
    ...products.map((p) => ({ url: absoluteUrl(`/p/${p.slug}`), changeFrequency: "daily" as const, priority: p.isFeatured ? 0.9 : 0.8 })),
  ];
}
