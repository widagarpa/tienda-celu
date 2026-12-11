import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SearchX, X } from "lucide-react";
import { ProductCard } from "@/components/catalog/product-card";
import { FiltersPanel } from "@/components/search/filters-panel";
import { SearchBox } from "@/components/search/search-box";
import { FiltersSheet, MyPhoneSuggestion, SortSelect } from "@/components/search/search-controls";
import { buttonVariants } from "@/components/ui/button";
import type { SubcategoryItem } from "@tienda-celu/contracts";
import { listAllProducts, listPhoneModels, listProducts, listSubcategories, toCatalogItems } from "@/lib/api";
import { categoriesIn, categoryMeta, qualityLabel, subcategoryName } from "@/lib/categories";
import { formatCop } from "@/lib/format";
import { brandsByCount, modelsByBrand, toCard } from "@/lib/product-helpers";
import { parseSearchParams } from "@/lib/parse-search-params";
import { hasFilters, searchHref, type SearchState } from "@/lib/search-params";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Buscar celulares, estuches y accesorios",
  description: "Busca por modelo, marca o producto: iPhone, Samsung, Xiaomi, estuches, vidrio templado, cargadores y controles para Play.",
};

const PAGE_SIZE = 24;
/** Modelos que se ven en "Para qué celular" sin marca elegida. */
const FILTER_MODELS = 12;

/** WEB-04 (catálogo con filtros) + WEB-07 (búsqueda con sugerencias). */
export default function BuscarPage({ searchParams }: PageProps<"/buscar">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:pt-6">
      <Suspense fallback={<SearchSkeleton />}>
        {searchParams.then((raw) => (
          <SearchResults state={parseSearchParams(raw)} />
        ))}
      </Suspense>
    </div>
  );
}

async function SearchResults({ state }: { state: SearchState }) {
  // Marcas y sugerencias salen de todo el catálogo (cacheado unos minutos), no de los primeros productos.
  const [models, catalog, subcategoryList] = await Promise.all([listPhoneModels(), listAllProducts(), listSubcategories()]);
  const model = models.items.find((m) => m.slug === state.modelo);

  const result = await listProducts({
    q: state.q,
    category: state.categoria,
    subcategory: state.subcategoria,
    brand: state.marca,
    condition: state.condicion,
    os: state.sistema,
    quality: state.calidad,
    phoneModelId: model?.id,
    minPriceCop: state.min,
    maxPriceCop: state.max,
    inStockOnly: state.disponible,
    sort: state.orden,
    page: state.pagina ?? 1,
    pageSize: PAGE_SIZE,
  });
  // Las tarjetas salen del resumen con sus variantes (contrato 0.9.0): una sola llamada.
  const cards = (await toCatalogItems(result.items)).map(toCard);
  // Búsqueda sin resultados: productos con casi todas las palabras (contrato 0.10.0).
  const alternatives = cards.length === 0 && result.suggestions?.length ? (await toCatalogItems(result.suggestions)).map(toCard) : [];

  const brands = brandsByCount(catalog);
  const categories = categoriesIn(catalog);
  // "Tipo": las subcategorías de la categoría elegida que tienen productos, en el orden del panel.
  const subcategories = state.categoria
    ? subcategoryList
        .filter((s) => s.category === state.categoria && catalog.some((p) => p.category === s.category && p.subcategory === s.key))
        .map(({ key, label }) => ({ key, label }))
    : [];
  const modelOptions = modelsByBrand(models.items, brands).map(({ id, slug, name, brand }) => ({ id, slug, name, brand }));
  // "Para qué celular": con marca elegida, sus modelos; sin marca, los primeros (con más de 100 modelos no caben todos).
  const shown = state.marca
    ? modelOptions.filter((m) => m.brand.toLowerCase() === state.marca!.toLowerCase())
    : modelOptions.slice(0, FILTER_MODELS);
  if (model && !shown.some((m) => m.id === model.id)) shown.push({ id: model.id, slug: model.slug, name: model.name, brand: model.brand });
  const filterModels = { items: shown, more: !state.marca && modelOptions.length > FILTER_MODELS };
  const suggestions = [...new Set([...models.items.map((m) => m.name), ...catalog.map((p) => p.name)])];
  const active = activeFilters(state, model?.name, subcategoryList);
  const page = state.pagina ?? 1;
  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  return (
    <>
      <SearchBox key={state.q ?? ""} state={state} suggestions={suggestions} autoFocus={!state.q && !hasFilters(state)} />

      <div className="mt-4 md:grid md:grid-cols-[230px_1fr] md:gap-8">
        <aside className="hidden md:block" aria-label="Filtros">
          <FiltersPanel state={state} brands={brands} models={filterModels} categories={categories} subcategories={subcategories} />
        </aside>

        <section aria-labelledby="resultados" className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FiltersSheet
              state={state}
              brands={brands}
              models={filterModels}
              categories={categories}
              subcategories={subcategories}
              activeCount={active.length}
              total={result.total}
            />
            <SortSelect state={state} />
            <MyPhoneSuggestion state={state} models={modelOptions} />
          </div>

          {active.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Filtros activos">
              {active.map((f) => (
                <li key={f.label}>
                  <Link
                    href={searchHref(state, f.remove)}
                    replace
                    scroll={false}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-primary/30 bg-accent pr-2 pl-3 text-xs font-semibold text-accent-foreground"
                  >
                    {f.label}
                    <X className="size-3.5" aria-label="Quitar filtro" />
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={searchHref({ q: state.q, orden: state.orden })}
                  replace
                  scroll={false}
                  className="inline-flex h-8 items-center px-2 text-xs font-semibold text-muted-foreground underline-offset-2 hover:underline"
                >
                  Limpiar todo
                </Link>
              </li>
            </ul>
          )}

          <h1 id="resultados" className="mt-4 mb-3 text-base font-bold sm:text-lg">
            {state.q ? (
              <>Resultados para “{state.q}”</>
            ) : model ? (
              <>Para tu {model.name}</>
            ) : state.sistema ? (
              state.sistema === "ios" ? "Para iPhone" : "Para Android"
            ) : (
              "Todos los productos"
            )}
            <span className="ml-2 text-sm font-semibold text-muted-foreground">
              {result.total} {result.total === 1 ? "producto" : "productos"}
            </span>
          </h1>

          {cards.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {cards.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <>
              <EmptyState state={state} />
              {alternatives.length > 0 && (
                <section aria-labelledby="quizas-titulo" className="mt-6">
                  <h2 id="quizas-titulo" className="mb-3 text-lg font-extrabold">
                    Quizás te sirva
                  </h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                    {alternatives.map((p) => (
                      <ProductCard key={p.id} p={p} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {pages > 1 && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Páginas">
              {page > 1 && (
                <Link href={searchHref(state, { pagina: page - 1 })} className={buttonVariants({ variant: "outline", className: "h-10 rounded-full px-5" })}>
                  Anterior
                </Link>
              )}
              <span className="text-sm text-muted-foreground">
                Página {page} de {pages}
              </span>
              {page < pages && (
                <Link href={searchHref(state, { pagina: page + 1 })} className={buttonVariants({ variant: "outline", className: "h-10 rounded-full px-5" })}>
                  Siguiente
                </Link>
              )}
            </nav>
          )}
        </section>
      </div>
    </>
  );
}

function EmptyState({ state }: { state: SearchState }) {
  const what = state.q ? `“${state.q}”` : "productos con esos filtros";
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-10 text-center">
      <SearchX className="size-10 text-muted-foreground" aria-hidden />
      <p className="font-bold">No encontramos {what}</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        Prueba con otras palabras o quita algún filtro. Si no lo tenemos, escríbenos: muchas veces te lo conseguimos.
      </p>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {hasFilters(state) && (
          <Link href={searchHref({ q: state.q })} className={buttonVariants({ variant: "outline", className: "h-10 rounded-full px-5" })}>
            Quitar filtros
          </Link>
        )}
        <a
          href={whatsappLink(`¡Hola! Estoy buscando ${state.q ? `"${state.q}"` : "un producto"} y no lo encontré en la tienda. ¿Lo tienen?`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center rounded-full bg-whatsapp px-5 text-sm font-bold text-whatsapp-foreground"
        >
          Preguntar por WhatsApp
        </a>
      </div>
    </div>
  );
}

/** Chips de filtros activos, cada uno con el cambio que lo quita. */
function activeFilters(s: SearchState, modelName: string | undefined, subcategoryList: SubcategoryItem[]): { label: string; remove: Partial<SearchState> }[] {
  const out: { label: string; remove: Partial<SearchState> }[] = [];
  if (s.sistema) out.push({ label: s.sistema === "ios" ? "iPhone" : "Android", remove: { sistema: undefined } });
  if (s.modelo) out.push({ label: modelName ?? s.modelo, remove: { modelo: undefined } });
  if (s.categoria) out.push({ label: categoryMeta[s.categoria].label, remove: { categoria: undefined, subcategoria: undefined } });
  if (s.categoria && s.subcategoria) out.push({ label: subcategoryName(subcategoryList, s.categoria, s.subcategoria), remove: { subcategoria: undefined } });
  if (s.condicion) out.push({ label: s.condicion === "nuevo" ? "Nuevo" : "Usado", remove: { condicion: undefined } });
  if (s.calidad) out.push({ label: qualityLabel[s.calidad], remove: { calidad: undefined } });
  if (s.marca) out.push({ label: s.marca, remove: { marca: undefined } });
  if (s.min !== undefined || s.max !== undefined) {
    const label =
      s.min !== undefined && s.max !== undefined
        ? `${formatCop(s.min)} – ${formatCop(s.max)}`
        : s.max !== undefined
          ? `Hasta ${formatCop(s.max)}`
          : `Desde ${formatCop(s.min!)}`;
    out.push({ label, remove: { min: undefined, max: undefined } });
  }
  if (s.disponible) out.push({ label: "Disponibles", remove: { disponible: undefined } });
  return out;
}

function SearchSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Cargando búsqueda">
      <div className="h-12 rounded-full bg-muted" />
      <div className="mt-4 flex gap-2">
        <div className="h-10 w-24 rounded-full bg-muted" />
        <div className="h-10 w-36 rounded-full bg-muted" />
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[3/4] rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
