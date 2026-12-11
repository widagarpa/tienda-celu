"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, Smartphone } from "lucide-react";
import type { Category, ProductSort } from "@tienda-celu/contracts";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useMyPhoneModel } from "@/lib/my-phone";
import { searchHref, sortLabels, type SearchState } from "@/lib/search-params";
import { FiltersPanel, type FilterModels, type ModelOption, type SubcategoryOption } from "./filters-panel";

/** Botón "Filtros" + panel inferior en celular. */
export function FiltersSheet({
  state,
  brands,
  models,
  categories,
  subcategories,
  activeCount,
  total,
}: {
  state: SearchState;
  brands: string[];
  models: FilterModels;
  categories: Category[];
  subcategories: SubcategoryOption[];
  activeCount: number;
  total: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button variant="outline" className="h-10 rounded-full px-4 font-semibold md:hidden">
            <SlidersHorizontal className="size-4" aria-hidden />
            Filtros
            {activeCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {activeCount}
              </span>
            )}
          </Button>
        }
      />
      <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl">
        <SheetHeader className="border-b pb-3">
          <SheetTitle className="text-lg font-bold">Filtros</SheetTitle>
        </SheetHeader>
        <div className="overflow-y-auto px-4">
          <FiltersPanel state={state} brands={brands} models={models} categories={categories} subcategories={subcategories} />
        </div>
        <SheetFooter className="pb-safe flex-row gap-2 border-t">
          {activeCount > 0 && (
            <Link
              href={searchHref({ q: state.q, orden: state.orden })}
              replace
              scroll={false}
              className="flex h-12 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground"
            >
              Limpiar
            </Link>
          )}
          <Button className="h-12 flex-1 rounded-full text-[15px] font-bold" onClick={() => setOpen(false)}>
            Ver {total} {total === 1 ? "producto" : "productos"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** Selector de orden. */
export function SortSelect({ state }: { state: SearchState }) {
  const router = useRouter();
  return (
    <label className="relative flex items-center">
      <span className="sr-only">Ordenar por</span>
      <select
        value={state.orden ?? "relevancia"}
        onChange={(e) => router.replace(searchHref(state, { orden: e.target.value as ProductSort }), { scroll: false })}
        className="h-10 appearance-none rounded-full border bg-card pr-8 pl-4 text-[13px] font-semibold outline-none focus:border-primary"
      >
        {(Object.keys(sortLabels) as ProductSort[]).map((s) => (
          <option key={s} value={s}>
            {sortLabels[s]}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-xs text-muted-foreground" aria-hidden>
        ▾
      </span>
    </label>
  );
}

/** Si el cliente guardó su celular y no está filtrando por él, se lo sugerimos. */
export function MyPhoneSuggestion({ state, models }: { state: SearchState; models: ModelOption[] }) {
  const ids = useMemo(() => models.map((m) => m.id), [models]);
  const [myId] = useMyPhoneModel(ids);
  const mine = models.find((m) => m.id === myId);
  if (!mine || state.modelo === mine.slug) return null;
  return (
    <Link
      href={searchHref(state, { modelo: mine.slug })}
      replace
      scroll={false}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground"
    >
      <Smartphone className="size-4" aria-hidden /> Solo para mi {mine.name}
    </Link>
  );
}
