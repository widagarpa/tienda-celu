import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ShieldCheck, Smartphone } from "lucide-react";
import { ProductCard } from "@/components/catalog/product-card";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { ProductGallery, type GallerySlide } from "@/components/product/product-gallery";
import { ProductPurchase } from "@/components/product/product-purchase";
import { SelectedVariantProvider } from "@/components/product/selected-variant";
import { Badge } from "@/components/ui/badge";
import { getProduct, listPhoneModels, listProducts, listSubcategories, toCatalogItems } from "@/lib/api";
import { categoryMeta, qualityLabel, subcategoryName } from "@/lib/categories";
import { formatCop } from "@/lib/format";
import { isRealPhoto, photoSizes } from "@/lib/images";
import { defaultVariant, toCard, type CatalogItem } from "@/lib/product-helpers";
import { SITE_NAME, absoluteUrl, jsonLd } from "@/lib/site";
import type { Category, PhoneModel, Product, ProductImage } from "@tienda-celu/contracts";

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
  const description = `${p.name} (${p.brand}) desde ${formatCop(min)}.${warranty} En Pereira, con domicilio a Dosquebradas y alrededores. Compra en línea o por WhatsApp.`;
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

/** Accesorios para un celular, en este orden: primero lo que lo protege. Gaming no va. */
const ACCESSORY_ORDER: Category[] = ["forros", "vidrios", "cargadores", "audio", "accesorios"];
const PROTECTION: Category[] = ["forros", "vidrios"];
const RELATED = 4;

/** Uno de cada categoría (en el orden de ACCESSORY_ORDER) antes de repetir: estuche, vidrio, cargador… */
function oneOfEach(items: CatalogItem[]): CatalogItem[] {
  const queues = ACCESSORY_ORDER.map((c) => items.filter((p) => p.category === c));
  const out: CatalogItem[] = [];
  for (let round = 0; queues.some((q) => q.length > round); round++) {
    for (const q of queues) if (q[round]) out.push(q[round]);
  }
  return out;
}

/**
 * Relacionados de la ficha, pedidos a la API con filtros (no de los primeros productos del catálogo):
 * - Celular disponible con modelo: accesorios que le sirven (misma regla de compatibilidad, por
 *   modelo y conector), uno de cada categoría empezando por estuches y vidrios, y primero lo de su
 *   modelo, su marca o genérico.
 * - Celular agotado, sin modelo o sin accesorios: otros celulares disponibles, primero de su marca.
 * - Accesorio: más de su categoría, disponibles.
 */
async function relatedFor(product: Product, phoneModel: PhoneModel | undefined): Promise<{ title: string; items: CatalogItem[] }> {
  const others = (items: CatalogItem[]) => items.filter((p) => p.id !== product.id);

  if (product.category !== "celulares") {
    const page = await listProducts({ category: product.category, inStockOnly: true, pageSize: RELATED + 1 });
    return { title: "También te puede servir", items: others(await toCatalogItems(page.items)).slice(0, RELATED) };
  }

  const inStock = product.variants.some((v) => v.stock > 0);
  if (phoneModel && inStock) {
    const page = await listProducts({ phoneModelId: phoneModel.id, inStockOnly: true, pageSize: 60 });
    const candidates = (await toCatalogItems(page.items)).filter((p) => ACCESSORY_ORDER.includes(p.category));
    // Primero lo hecho para ese modelo y lo universal de su marca o genérico; lo de otras marcas solo
    // si no alcanza (un cargador de MacBook le sirve a un Galaxy, pero no es lo que conviene ofrecer).
    const fit = (p: CatalogItem) =>
      p.compatibleModelIds.includes(phoneModel.id) ? 0 : p.brand === product.brand || p.brand === "Genérico" ? 1 : 2;
    const fitting = candidates.filter((p) => fit(p) < 2).sort((a, b) => fit(a) - fit(b));
    const others = candidates.filter((p) => fit(p) === 2);
    const items = [...oneOfEach(fitting), ...oneOfEach(others)].slice(0, RELATED);
    if (items.length > 0) {
      const protects = items.some((p) => PROTECTION.includes(p.category));
      return { title: protects ? "Protégelo desde el primer día" : `Accesorios para el ${phoneModel.name}`, items };
    }
  }

  const [sameBrand, anyBrand] = await Promise.all([
    listProducts({ category: "celulares", brand: product.brand, inStockOnly: true, pageSize: RELATED + 1 }),
    listProducts({ category: "celulares", inStockOnly: true, pageSize: RELATED * 2 }),
  ]);
  const byId = new Map((await toCatalogItems([...sameBrand.items, ...anyBrand.items])).map((p) => [p.id, p]));
  return {
    title: inStock ? "Otros celulares que te pueden gustar" : "Celulares parecidos disponibles",
    items: others([...byId.values()]).slice(0, RELATED),
  };
}

async function RelatedProducts({ product, phoneModel }: { product: Product; phoneModel: PhoneModel | undefined }) {
  const { title, items } = await relatedFor(product, phoneModel);
  if (items.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby="related-title">
      <h2 id="related-title" className="mb-3 text-base font-bold sm:text-lg">
        {title}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {items.map((p) => (
          <ProductCard key={p.id} p={toCard(p)} />
        ))}
      </div>
    </section>
  );
}

async function ProductDetails({ slug }: { slug: string }) {
  const [product, models, subcategories] = await Promise.all([getProduct(slug), listPhoneModels(), listSubcategories()]);
  if (!product) notFound();

  const modelName = new Map(models.items.map((m) => [m.id, m.name]));
  const compatibleNames = product.compatibleModelIds.map((id) => modelName.get(id)).filter(Boolean) as string[];
  const isPhone = product.category === "celulares";
  const phoneModel = isPhone ? models.items.find((m) => m.id === product.phoneModelId) : undefined;
  const initialVariant = (defaultVariant(product) ?? product.variants[0]!).id;
  const gallery = gallerySlides(product, initialVariant);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(productJsonLd(product))} />
      <SelectedVariantProvider initial={initialVariant}>
        <div className="mt-2 grid gap-5 md:grid-cols-2 md:gap-10">
          {/* Fotos: las de la variante elegida o las del producto (WEB-06) */}
          <div className="min-w-0 md:sticky md:top-20 md:self-start">
            <ProductGallery name={product.name} {...gallery} />
          </div>

          {/* Info y compra */}
          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span>{product.brand}</span>
                <span aria-hidden>·</span>
                <span>{categoryMeta[product.category].label}</span>
                {product.subcategory && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{subcategoryName(subcategories, product.category, product.subcategory)}</span>
                  </>
                )}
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
      </SelectedVariantProvider>

      {/* Los relacionados no frenan la ficha: llegan después si tardan. */}
      <Suspense fallback={null}>
        <RelatedProducts product={product} phoneModel={phoneModel} />
      </Suspense>
    </>
  );
}

/**
 * Fotos de la galería armadas en el servidor (WEB-06): las del producto y las propias de cada
 * variante que tenga. Las de relleno no se muestran; sin ninguna real queda el ícono de la categoría.
 * Solo la primera foto de lo que se ve al abrir se pide con prioridad.
 */
function gallerySlides(product: Product, initialVariant: string) {
  const slides = (images: ProductImage[], preloadFirst: boolean): GallerySlide[] => {
    const real = images.filter((img) => isRealPhoto(img.url));
    if (real.length === 0) {
      return [
        {
          key: "icono",
          photo: <ProductThumb category={product.category} alt={product.name} className="aspect-[4/3] md:aspect-square" iconClassName="size-24 md:size-28" />,
          thumb: null,
        },
      ];
    }
    return real.map((img, i) => ({
      key: `${i}-${img.url}`,
      photo: (
        <ProductThumb
          category={product.category}
          src={img.url}
          alt={img.alt || (real.length > 1 ? `${product.name}, foto ${i + 1}` : product.name)}
          sizes={photoSizes.product}
          preload={preloadFirst && i === 0}
          className="aspect-[4/3] md:aspect-square"
          iconClassName="size-24 md:size-28"
        />
      ),
      thumb: <ProductThumb category={product.category} src={img.url} sizes="64px" className="size-full" iconClassName="size-6" />,
    }));
  };

  const initialHasOwn = product.variants.some((v) => v.id === initialVariant && v.images.some((img) => isRealPhoto(img.url)));
  const byVariant: Record<string, GallerySlide[]> = {};
  for (const v of product.variants) {
    if (v.images.some((img) => isRealPhoto(img.url))) byVariant[v.id] = slides(v.images, v.id === initialVariant);
  }
  return { general: slides(product.images, !initialHasOwn), byVariant };
}
