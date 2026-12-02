"use client";

import { Suspense, useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { Category } from "@tienda-celu/contracts";
import { ProductGrid, ProductGridSkeleton, ProductsLoadFailed } from "@/components/catalog/product-grid";
import type { CardProduct } from "@/lib/product-helpers";
import { categoryMeta } from "@/lib/categories";
import { useMyPhoneModel } from "@/lib/my-phone";
import { productGroupsUrl, useProductGroups } from "@/lib/product-groups";
import { searchHref } from "@/lib/search-params";
import { cn } from "@/lib/utils";

type ModelOption = { id: string; slug: string; name: string; brand: string };
type Filter = { model: ModelOption | null; category: Category | null };

/** Tarjetas que muestra la home con un modelo o una categoría elegidos; el resto está en "Ver todo". */
const LIMIT = 24;

/**
 * Bloque interactivo de la home: "¿Cuál es tu celular?" + categorías + productos.
 * Abre en `defaultCategory` (Celulares), cuya lista llega del servidor; sin categoría ni modelo es "Lo más pedido". Con un modelo o una categoría, la lista
 * la arma la API con todo el catálogo (GET /api/productos), no un filtro sobre esos primeros productos.
 * El modelo elegido se recuerda en el navegador (useMyPhoneModel, base de WEB-05).
 */
export function HomeCatalog({
  products,
  categories,
  defaultCategory,
  phoneModels,
}: {
  /** Lo de `defaultCategory` (o lo más pedido si es null), en el HTML de la página. */
  products: CardProduct[];
  /** Categorías que tienen productos en la tienda, en orden. */
  categories: Category[];
  /** Categoría con la que abre la portada. */
  defaultCategory: Category | null;
  phoneModels: ModelOption[];
}) {
  const modelIds = useMemo(() => phoneModels.map((m) => m.id), [phoneModels]);
  const [modelId, chooseModel] = useMyPhoneModel(modelIds);
  const [category, setCategory] = useState<Category | null>(defaultCategory);
  const model = phoneModels.find((m) => m.id === modelId) ?? null;

  const initial = useMemo<Filter>(() => ({ model: null, category: defaultCategory }), [defaultCategory]);
  const filter = useMemo<Filter>(
    () => (model || category !== defaultCategory ? { model, category } : initial),
    [model, category, defaultCategory, initial],
  );
  // Mientras llega la lista nueva, el título y la lista anteriores se quedan (atenuados), sin saltar
  // a un esqueleto. Los botones sí cambian enseguida.
  const shown = useDeferredValue(filter, initial);
  const loading = shown !== filter;

  const url =
    shown === initial
      ? null
      : productGroupsUrl({ modelId: shown.model?.id, categories: shown.category ? [shown.category] : [], limit: LIMIT });
  const heading = [shown.category ? categoryMeta[shown.category].label : shown.model ? "Para tu " + shown.model.name : "Lo más pedido"]
    .concat(shown.category && shown.model ? [`· ${shown.model.name}`] : [])
    .join(" ");
  const emptyText =
    `Aún no tenemos ${shown.category ? categoryMeta[shown.category].label.toLowerCase() : "productos"}` +
    `${shown.model ? ` para ${shown.model.name}` : ""}. Escríbenos por WhatsApp y te lo conseguimos.`;

  return (
    <div className="space-y-6">
      {/* ¿Cuál es tu celular? */}
      <section aria-labelledby="mi-celu-title" className="rounded-2xl bg-muted p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="mi-celu-title" className="text-lg font-extrabold tracking-tight">
              ¿Cuál es tu celular?
            </h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {model ? `Te mostramos solo lo que le sirve a tu ${model.name}.` : "Elígelo y te mostramos solo lo que le sirve."}
            </p>
          </div>
          {model && (
            <button
              type="button"
              onClick={() => chooseModel(null)}
              className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-accent"
            >
              <X className="size-3.5" aria-hidden /> Quitar
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:-mx-5 sm:px-5" role="group" aria-label="Modelos">
          {phoneModels.map((m) => {
            const on = m.id === modelId;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => chooseModel(on ? null : m.id)}
                className={cn(
                  "h-10 shrink-0 rounded-full px-4 text-[13.5px] font-semibold transition-colors",
                  on ? "bg-primary text-primary-foreground" : "bg-card text-card-foreground hover:bg-accent",
                )}
              >
                {m.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Categorías */}
      <section aria-label="Categorías">
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {categories.map((c) => {
            const { label, icon: Icon } = categoryMeta[c];
            const on = c === category;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setCategory(on ? null : c)}
                className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5"
              >
                <span
                  className={cn(
                    "grid size-14 place-items-center rounded-2xl transition-colors",
                    on ? "bg-primary text-primary-foreground" : "bg-muted text-primary group-hover:bg-accent",
                  )}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span className={cn("text-center text-[11.5px] leading-tight font-semibold", on && "text-primary")}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Productos */}
      <section aria-labelledby="productos-title">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 id="productos-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">
            {heading}
          </h2>
          <Link
            href={searchHref({}, { modelo: shown.model?.slug, categoria: shown.category ?? undefined })}
            className="text-[13px] font-semibold text-primary underline-offset-2 hover:underline"
          >
            Ver todo
          </Link>
        </div>
        <div aria-busy={loading} className={cn("transition-opacity", loading && "opacity-60")}>
          {/* Lo que pide el navegador (modelo o categoría). La Suspense queda montada siempre: al cambiar
              de filtro, React deja la lista anterior mientras llega la nueva, en vez de un esqueleto. */}
          <Suspense fallback={<ProductGridSkeleton count={8} />}>
            {url && <FilteredProducts url={url} emptyText={emptyText} />}
          </Suspense>
          {/* La lista con la que abre (Celulares) llega del servidor, en el HTML de la página. */}
          {!url && <Products items={products} emptyText={emptyText} />}
        </div>
      </section>
    </div>
  );
}

function Products({ items, emptyText }: { items: CardProduct[]; emptyText: string }) {
  return items.length > 0 ? (
    <ProductGrid products={items} />
  ) : (
    <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">{emptyText}</p>
  );
}

/** Lo del modelo y/o la categoría, pedido al servidor. "Reintentar" vuelve a montar y a pedir. */
function FilteredProducts({ url, emptyText }: { url: string; emptyText: string }) {
  const [attempt, setAttempt] = useState(0);
  return <FilteredProductsAttempt key={attempt} url={url} emptyText={emptyText} onRetry={() => setAttempt((n) => n + 1)} />;
}

function FilteredProductsAttempt({ url, emptyText, onRetry }: { url: string; emptyText: string; onRetry: () => void }) {
  const result = useProductGroups(url);
  if (!result.ok) return <ProductsLoadFailed onRetry={onRetry} />;
  return <Products items={result.groups[0]?.items ?? []} emptyText={emptyText} />;
}
