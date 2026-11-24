"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { Category, Connector } from "@tienda-celu/contracts";
// Solo la regla, sin zod: el contrato completo pesaría ~38 KB en el navegador.
import { fitsPhoneModel } from "@tienda-celu/contracts/compatibility";
import { ProductCard } from "@/components/catalog/product-card";
import type { CardProduct } from "@/lib/product-helpers";
import { categoryMeta, categoryOrder } from "@/lib/categories";
import { useMyPhoneModel } from "@/lib/my-phone";
import { cn } from "@/lib/utils";

type ModelOption = { id: string; name: string; brand: string; connector: Connector | null };

/**
 * Bloque interactivo de la home: "¿Cuál es tu celular?" + categorías + productos.
 * El modelo elegido se recuerda en el navegador (useMyPhoneModel, base de WEB-05).
 */
export function HomeCatalog({ products, phoneModels }: { products: CardProduct[]; phoneModels: ModelOption[] }) {
  const modelIds = useMemo(() => phoneModels.map((m) => m.id), [phoneModels]);
  const [modelId, chooseModel] = useMyPhoneModel(modelIds);
  const [category, setCategory] = useState<Category | null>(null);

  const model = phoneModels.find((m) => m.id === modelId) ?? null;

  const visible = useMemo(
    () =>
      products.filter(
        (p) => (!model || fitsPhoneModel(p, model)) && (!category || p.category === category),
      ),
    [products, model, category],
  );

  const availableCategories = categoryOrder.filter((c) => products.some((p) => p.category === c));

  const heading = [category ? categoryMeta[category].label : model ? "Para tu " + model.name : "Lo más pedido"]
    .concat(category && model ? [`· ${model.name}`] : [])
    .join(" ");

  return (
    <div className="space-y-6">
      {/* ¿Cuál es tu celular? */}
      <section aria-labelledby="mi-celu-title" className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="mi-celu-title" className="text-base font-bold">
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
                  on ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent",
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
          {availableCategories.map((c) => {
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
                    "grid size-14 place-items-center rounded-xl border transition-colors",
                    on ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary group-hover:bg-accent",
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
          <h2 id="productos-title" className="text-base font-bold sm:text-lg">
            {heading}
          </h2>
          <Link
            href={category ? `/buscar?categoria=${category}` : "/buscar"}
            className="text-[13px] font-semibold text-primary underline-offset-2 hover:underline"
          >
            Ver todo
          </Link>
        </div>
        {visible.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {visible.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
            Aún no tenemos {category ? categoryMeta[category].label.toLowerCase() : "productos"}
            {model ? ` para ${model.name}` : ""}. Escríbenos por WhatsApp y te lo conseguimos.
          </p>
        )}
      </section>
    </div>
  );
}
