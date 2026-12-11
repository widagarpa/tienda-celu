import Link from "next/link";
import { Search } from "lucide-react";
import { HomeCatalog } from "@/components/home/home-catalog";
import { Hero } from "@/components/home/hero";
import { TrustStrip } from "@/components/home/trust-strip";
import type { Metadata } from "next";
import type { StoreInfo } from "@tienda-celu/contracts";
import { getStoreInfo, listAllProducts, listCatalogForHome, listPhoneModels } from "@/lib/api";
import { categoriesIn } from "@/lib/categories";
import { brandsByCount, modelsByBrand, toCard } from "@/lib/product-helpers";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, absoluteUrl, jsonLd, socialProfiles } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Tienda física en Pereira para Google (búsquedas "celulares cerca de mí", BIZ-06). */
function storeJsonLd(store: StoreInfo) {
  const hasAddress = store.address.trim() !== "" && !/ejemplo/i.test(store.address);
  return {
    "@context": "https://schema.org",
    "@type": "MobilePhoneStore",
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    logo: absoluteUrl("/brand/logo.jpg"),
    image: absoluteUrl("/opengraph-image"),
    telephone: store.whatsappNumber ? `+${store.whatsappNumber}` : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: hasAddress ? store.address : undefined,
      addressLocality: store.city,
      addressRegion: store.department,
      addressCountry: "CO",
    },
    areaServed: { "@type": "Country", name: "Colombia" },
    currenciesAccepted: "COP",
    sameAs: socialProfiles.length ? socialProfiles : undefined,
  };
}

export default async function Home() {
  const [all, models, store] = await Promise.all([listAllProducts(), listPhoneModels(), getStoreInfo()]);
  // Las categorías salen de todo el catálogo, no de los primeros productos (que pueden ser solo celulares).
  const categories = categoriesIn(all);
  // La portada abre en Celulares (decisión del usuario, 2026-12-02); sin celulares, "Lo más pedido".
  const defaultCategory = categories.includes("celulares") ? "celulares" : null;
  const catalog = await listCatalogForHome(24, defaultCategory ?? undefined);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 pt-4 sm:pt-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(storeJsonLd(store))} />
      <Link
        href="/buscar"
        className="flex h-12 items-center gap-2.5 rounded-full bg-muted px-4 text-[14px] text-muted-foreground transition-colors hover:bg-accent"
      >
        <Search className="size-[18px] shrink-0" aria-hidden />
        <span className="truncate">Busca: iPhone 13, estuche, control play 5…</span>
      </Link>

      <Hero />
      <TrustStrip />
      <HomeCatalog
        products={catalog.map(toCard)}
        categories={categories}
        defaultCategory={defaultCategory}
        phoneModels={modelsByBrand(models.items, brandsByCount(all)).map(({ id, slug, name, brand }) => ({ id, slug, name, brand }))}
      />
    </div>
  );
}
