import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ShieldCheck, Smartphone } from "lucide-react";
import { ProductCard } from "@/components/catalog/product-card";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { ProductPurchase } from "@/components/product/product-purchase";
import { Badge } from "@/components/ui/badge";
import { getProduct, listCatalogForHome, listPhoneModels, listProducts } from "@/lib/api";
import { categoryMeta, qualityLabel } from "@/lib/categories";
import { fitsPhoneModel } from "@tienda-celu/contracts/compatibility";
import { formatCop } from "@/lib/format";
import { photoSizes } from "@/lib/images";
import { toCard } from "@/lib/product-helpers";
import { SITE_NAME, absoluteUrl, jsonLd } from "@/lib/site";
import type { Product } from "@tienda-celu/contracts";

export async function generateStaticParams() {
  const { items } = await listProducts({ pageSize: 60 });
  return items.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "Producto no encontrado", robots: { index: false } };
  const min = Math.min(...p.variants.map((v) => v.priceCop));
  const warranty = p.warrantyMonths > 0 ? ` Garantía de ${p.warrantyMonths} ${p.warrantyMonths === 1 ? "mes" : "meses"}.` : "";
  const description = `${p.name} (${p.brand}) desde ${formatCop(min)}.${warranty} En Pereira, con envíos a toda Colombia. Compra en línea o por WhatsApp.`;
  const url = `/p/${p.slug}`;
  return {
    title: p.name,
    description,
    alternates: { canonical: url },
    openGraph: { title: p.name, description, url, type: "website" },
  };
}

/** Datos estructurados para Google (precio, disponibilidad, condición) → resultados con precio. */
function productJsonLd(p: Product) {
  const url = absoluteUrl(`/p/${p.slug}`);
  const offers = p.variants.map((v) => ({
    "@type": "Offer",
    sku: v.sku,
    name: v.label,
    price: v.priceCop,
    priceCurrency: "COP",
    availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    itemCondition: v.condition.type === "nuevo" ? "https://schema.org/NewCondition" : "https://schema.org/RefurbishedCondition",
    url,
    seller: { "@type": "Organization", name: SITE_NAME },
  }));
  const prices = p.variants.map((v) => v.priceCop);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description || undefined,
    brand: { "@type": "Brand", name: p.brand },
    image: p.images.map((i) => i.url),
    sku: p.variants.length === 1 ? p.variants[0].sku : undefined,
    url,
    offers:
      offers.length === 1
        ? offers[0]
        : {
            "@type": "AggregateOffer",
            priceCurrency: "COP",
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: offers.length,
            offers,
          },
  };
}

/**
 * El "Volver" es parte del App Shell (igual para todo producto); lo que depende del
 * slug va dentro de Suspense para que la navegación sea instantánea (Next 16).
 */
export default function ProductPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:pt-6">
      <Link
        href="/"
        className="-ml-2 inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted-foreground hover:bg-accent"
      >
        <ChevronLeft className="size-4" aria-hidden /> Volver
      </Link>
      <Suspense fallback={<ProductSkeleton />}>
        {params.then(({ slug }) => (
          <ProductDetails slug={slug} />
        ))}
      </Suspense>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="mt-2 grid animate-pulse gap-5 md:grid-cols-2 md:gap-10" aria-busy="true" aria-label="Cargando producto">
      <div className="aspect-[4/3] rounded-xl bg-muted md:aspect-square" />
      <div className="space-y-4">
        <div className="h-4 w-1/3 rounded bg-muted" />
        <div className="h-8 w-3/4 rounded bg-muted" />
        <div className="h-10 w-1/2 rounded bg-muted" />
        <div className="h-24 rounded-xl bg-muted" />
        <div className="h-12 rounded-full bg-muted" />
      </div>
    </div>
  );
}

async function ProductDetails({ slug }: { slug: string }) {
  const [product, models, catalog] = await Promise.all([getProduct(slug), listPhoneModels(), listCatalogForHome()]);
  if (!product) notFound();

  const modelName = new Map(models.items.map((m) => [m.id, m.name]));
  const compatibleNames = product.compatibleModelIds.map((id) => modelName.get(id)).filter(Boolean) as string[];
  const isPhone = product.category === "celulares";
  const phoneModel = isPhone ? models.items.find((m) => m.id === product.phoneModelId) : undefined;

  // Para un celular: accesorios que le sirven (misma regla que la API, por modelo y conector).
  // Para un accesorio: más de la misma categoría.
  const related = catalog
    .filter((p) => p.id !== product.id)
    .filter((p) =>
      phoneModel
        ? p.category !== "celulares" && p.category !== "gaming" && fitsPhoneModel(p, phoneModel)
        : p.category === product.category,
    )
    .slice(0, 4)
    .map(toCard);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(productJsonLd(product))} />
      <div className="mt-2 grid gap-5 md:grid-cols-2 md:gap-10">
        {/* Foto */}
        <div className="overflow-hidden rounded-xl border bg-card md:sticky md:top-20 md:self-start">
          <ProductThumb
            category={product.category}
            src={product.images[0]?.url}
            alt={product.images[0]?.alt || product.name}
            sizes={photoSizes.product}
            preload
            className="aspect-[4/3] md:aspect-square"
            iconClassName="size-24 md:size-28"
          />
        </div>

        {/* Info y compra */}
        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span>{product.brand}</span>
              <span aria-hidden>·</span>
              <span>{categoryMeta[product.category].label}</span>
              {product.quality && (
                <Badge variant="secondary" className="rounded-full text-[10px] font-bold uppercase">
                  {qualityLabel[product.quality]}
                </Badge>
              )}
            </div>
            <h1 className="mt-1 text-2xl leading-tight font-extrabold sm:text-3xl">{product.name}</h1>
          </div>

          <ProductPurchase product={product} />

          {/* Garantía */}
          <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            <div className="text-sm">
              <p className="font-bold">
                {product.warrantyMonths > 0
                  ? `${product.warrantyMonths} ${product.warrantyMonths === 1 ? "mes" : "meses"} de garantía`
                  : "Garantía por defectos de fábrica"}
              </p>
              <p className="text-muted-foreground">
                {isPhone
                  ? "Probado antes de entregarlo. Si algo falla, te respondemos por WhatsApp."
                  : "Si llega con defecto, te lo cambiamos."}{" "}
                <Link href="/garantia" className="font-semibold text-primary underline-offset-2 hover:underline">
                  Ver qué cubre
                </Link>
              </p>
            </div>
          </div>

          {/* Compatibilidad */}
          {!isPhone && compatibleNames.length > 0 && (
            <div className="rounded-xl border bg-card p-4">
              <p className="flex items-center gap-2 text-sm font-bold">
                <Smartphone className="size-4 text-primary" aria-hidden /> Compatible con
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {compatibleNames.map((n) => (
                  <li key={n} className="rounded-full bg-secondary px-3 py-1 text-[13px] font-semibold">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {product.description && (
            <div>
              <h2 className="text-sm font-bold">Descripción</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{product.description}</p>
            </div>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-10" aria-labelledby="related-title">
          <h2 id="related-title" className="mb-3 text-base font-bold sm:text-lg">
            {isPhone ? "Protégelo desde el primer día" : "También te puede servir"}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
