"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Search, Smartphone } from "lucide-react";
import type { Category } from "@tienda-celu/contracts";
import { ProductGrid, ProductGridSkeleton, ProductsLoadFailed } from "@/components/catalog/product-grid";
import { Button } from "@/components/ui/button";
import { categoryMeta } from "@/lib/categories";
import { useMyPhoneModel } from "@/lib/my-phone";
import { productGroupsUrl, useProductGroups, type ProductGroup } from "@/lib/product-groups";
import { searchHref } from "@/lib/search-params";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

type Model = { id: string; slug: string; name: string; brand: string; aliases: string[] };

/** Categorías que tiene sentido mostrar "para tu celular": accesorios (no otros celulares, gaming, tablets…). */
const FOR_MY_PHONE: Category[] = ["forros", "vidrios", "cargadores", "audio", "accesorios"];
/** Tarjetas por categoría; el resto está en "Ver los N". */
const PER_SECTION = 4;

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/**
 * WEB-05: el modelo se elige y se recuerda en el navegador; lo que le sirve lo filtra la API con todo
 * el catálogo (GET /api/productos), por categoría.
 */
export function MyPhoneView({ models }: { models: Model[] }) {
  const hydrated = useHydrated();
  const ids = useMemo(() => models.map((m) => m.id), [models]);
  const [modelId, setModelId] = useMyPhoneModel(ids);
  const [changing, setChanging] = useState(false);
  const model = models.find((m) => m.id === modelId);

  if (!hydrated) {
    return <div className="h-48 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Cargando" />;
  }

  if (!model || changing) {
    return (
      <ModelPicker
        models={models}
        current={model?.id}
        onPick={(id) => {
          setModelId(id);
          setChanging(false);
          window.scrollTo({ top: 0 });
        }}
        onCancel={model ? () => setChanging(false) : undefined}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Mi celular */}
      <section className="flex items-center gap-4 rounded-xl bg-gradient-to-br from-hero-from to-hero-to p-4 text-hero-foreground sm:p-5">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15">
          <Smartphone className="size-7" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold opacity-80">Tu celular</p>
          <h1 className="truncate text-xl font-extrabold">{model.name}</h1>
          <p className="text-xs opacity-80">{model.brand}</p>
        </div>
        <button
          type="button"
          onClick={() => setChanging(true)}
          className="h-9 shrink-0 rounded-full bg-white/15 px-4 text-sm font-bold transition-colors hover:bg-white/25"
        >
          Cambiar
        </button>
      </section>

      <MyPhoneSections model={model} />

      <p className="text-center text-sm text-muted-foreground">
        ¿Buscas algo que no ves?{" "}
        <a
          href={whatsappLink(`¡Hola! Tengo un ${model.name}. ¿Qué estuches, vidrios o accesorios tienen para él?`)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-primary underline underline-offset-2"
        >
          Pregúntanos por WhatsApp
        </a>
      </p>
    </div>
  );
}

function ModelPicker({
  models,
  current,
  onPick,
  onCancel,
}: {
  models: Model[];
  current?: string;
  onPick: (id: string) => void;
  onCancel?: () => void;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const v = normalize(q.trim());
    if (!v) return models;
    return models.filter((m) => [m.name, m.brand, ...m.aliases].some((t) => normalize(t).includes(v)));
  }, [q, models]);
  const brands = [...new Set(filtered.map((m) => m.brand))];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">¿Cuál es tu celular?</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Lo guardamos en este celular y te mostramos solo los estuches, vidrios y cargadores que le sirven.
        </p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Busca tu modelo: iPhone 13, A55…"
          aria-label="Buscar modelo"
          className="h-12 w-full rounded-full border bg-card pr-4 pl-11 text-[15px] outline-none focus:border-primary focus:ring-3 focus:ring-ring/25"
        />
      </div>

      {brands.map((brand) => (
        <section key={brand} aria-label={brand}>
          <h2 className="mb-2 text-[13px] font-bold text-muted-foreground">{brand}</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {filtered
              .filter((m) => m.brand === brand)
              .map((m) => {
                const on = m.id === current;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onPick(m.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex h-14 w-full items-center justify-between gap-2 rounded-lg border bg-card px-4 text-left text-sm font-semibold transition-colors",
                        on ? "border-primary bg-accent text-accent-foreground ring-1 ring-primary" : "hover:border-primary/40",
                      )}
                    >
                      {m.name}
                      {on && <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden />}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}

      {filtered.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-5 text-center text-sm">
          <p className="font-semibold">Aún no tenemos “{q}” en la lista.</p>
          <a
            href={whatsappLink(`¡Hola! Tengo un ${q}. ¿Tienen estuches o vidrios para ese modelo?`)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block font-semibold text-primary underline underline-offset-2"
          >
            Pregúntanos por WhatsApp
          </a>
        </div>
      )}

      {onCancel && (
        <Button variant="outline" className="h-11 w-full rounded-full" onClick={onCancel}>
          Cancelar
        </Button>
      )}
    </div>
  );
}

/** Una sección por categoría con lo que le sirve al modelo. "Reintentar" vuelve a montar y a pedir. */
function MyPhoneSections({ model }: { model: Model }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <Suspense fallback={<SectionsSkeleton />}>
      <MyPhoneSectionsAttempt key={`${model.id}:${attempt}`} model={model} onRetry={() => setAttempt((n) => n + 1)} />
    </Suspense>
  );
}

function MyPhoneSectionsAttempt({ model, onRetry }: { model: Model; onRetry: () => void }) {
  const result = useProductGroups(productGroupsUrl({ modelId: model.id, categories: FOR_MY_PHONE, limit: PER_SECTION }));
  if (!result.ok) return <ProductsLoadFailed onRetry={onRetry} />;

  const sections = result.groups.filter((g): g is ProductGroup & { category: Category } => g.category !== null && g.total > 0);
  if (sections.length === 0) return <NothingYet modelName={model.name} />;

  return sections.map(({ category, total, items }) => (
    <section key={category} aria-labelledby={`sec-${category}`}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id={`sec-${category}`} className="text-base font-bold sm:text-lg">
          {categoryMeta[category].label} para tu {model.name}
        </h2>
        <Link
          href={searchHref({}, { modelo: model.slug, categoria: category })}
          className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-primary"
        >
          {total > items.length ? `Ver los ${total}` : "Ver todos"} <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <ProductGrid products={items} />
    </section>
  ));
}

function SectionsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando productos">
      <div className="h-6 w-48 animate-pulse rounded bg-muted" />
      <ProductGridSkeleton count={4} />
    </div>
  );
}

function NothingYet({ modelName }: { modelName: string }) {
  return (
    <div className="rounded-xl border border-dashed bg-card p-6 text-center">
      <p className="font-bold">Todavía no tenemos accesorios para tu {modelName} en la tienda en línea.</p>
      <p className="mt-1 text-sm text-muted-foreground">Escríbenos: muchas veces te lo conseguimos en pocos días.</p>
    </div>
  );
}
