"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Search, Smartphone } from "lucide-react";
import type { Category, Connector } from "@tienda-celu/contracts";
// Solo la regla, sin zod: el contrato completo pesaría ~38 KB en el navegador.
import { fitsPhoneModel } from "@tienda-celu/contracts/compatibility";
import { ProductCard } from "@/components/catalog/product-card";
import { Button } from "@/components/ui/button";
import { categoryMeta, categoryOrder } from "@/lib/categories";
import { useMyPhoneModel } from "@/lib/my-phone";
import type { CardProduct } from "@/lib/product-helpers";
import { searchHref } from "@/lib/search-params";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

type Model = { id: string; slug: string; name: string; brand: string; aliases: string[]; connector: Connector | null };

/** Categorías que tiene sentido mostrar "para tu celular" (no otros celulares ni gaming). */
const FOR_MY_PHONE: Category[] = categoryOrder.filter((c) => c !== "celulares" && c !== "gaming");

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function MyPhoneView({ models, products }: { models: Model[]; products: CardProduct[] }) {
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

  const sections = FOR_MY_PHONE.map((c) => ({
    category: c,
    items: products.filter((p) => p.category === c && fitsPhoneModel(p, model)),
  })).filter((s) => s.items.length > 0);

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

      {sections.length === 0 ? (
        <NothingYet modelName={model.name} />
      ) : (
        sections.map(({ category, items }) => (
          <section key={category} aria-labelledby={`sec-${category}`}>
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 id={`sec-${category}`} className="text-base font-bold sm:text-lg">
                {categoryMeta[category].label} para tu {model.name}
              </h2>
              <Link
                href={searchHref({}, { modelo: model.slug, categoria: category })}
                className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-primary"
              >
                Ver todos <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {items.slice(0, 4).map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          </section>
        ))
      )}

      <p className="text-center text-sm text-muted-foreground">
        ¿Buscas algo que no ves?{" "}
        <a
          href={whatsappLink(`¡Hola! Tengo un ${model.name}. ¿Qué forros, vidrios o accesorios tienen para él?`)}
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
          Lo guardamos en este celular y te mostramos solo los forros, vidrios y cargadores que le sirven.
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
            href={whatsappLink(`¡Hola! Tengo un ${q}. ¿Tienen forros o vidrios para ese modelo?`)}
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

function NothingYet({ modelName }: { modelName: string }) {
  return (
    <div className="rounded-xl border border-dashed bg-card p-6 text-center">
      <p className="font-bold">Todavía no tenemos accesorios para tu {modelName} en la tienda en línea.</p>
      <p className="mt-1 text-sm text-muted-foreground">Escríbenos: muchas veces te lo conseguimos en pocos días.</p>
    </div>
  );
}
