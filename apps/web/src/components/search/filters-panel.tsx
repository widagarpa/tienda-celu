import Link from "next/link";
import { Check } from "lucide-react";
import type { Category } from "@tienda-celu/contracts";
import { categoryMeta, qualityLabel } from "@/lib/categories";
import { priceRanges, searchHref, type SearchState } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export type ModelOption = { id: string; slug: string; name: string };
/** Los modelos que caben en el filtro y si hay más (entonces se ofrece /mi-celu, que tiene buscador). */
export type FilterModels = { items: ModelOption[]; more: boolean };
/** (0.14.0) Subcategoría de la categoría elegida: clave y nombre visible. */
export type SubcategoryOption = { key: string; label: string };

/**
 * Filtros como enlaces: cada opción es un link a la URL con ese filtro puesto o quitado.
 * Funciona sin JavaScript, se puede compartir y el botón "atrás" deshace el último filtro.
 */
export function FiltersPanel({
  state,
  brands,
  models,
  categories,
  subcategories,
}: {
  state: SearchState;
  brands: string[];
  models: FilterModels;
  /** Las que tienen productos (categoriesIn), en orden: nunca una categoría vacía o que la API no conozca. */
  categories: Category[];
  /** Las de la categoría elegida que tienen productos, en orden. Vacío sin categoría. */
  subcategories: SubcategoryOption[];
}) {
  return (
    <div className="space-y-6">
      {/* La marca va primero: es lo primero que la gente busca (Apple, Xiaomi, Samsung…). */}
      {brands.length > 1 && (
        <Group title="Marca">
          {brands.map((b) => (
            <Chip key={b} on={state.marca === b} href={searchHref(state, { marca: state.marca === b ? undefined : b })}>
              {b}
            </Chip>
          ))}
        </Group>
      )}

      <Group title="Sistema">
        <Chip on={state.sistema === "ios"} href={searchHref(state, { sistema: state.sistema === "ios" ? undefined : "ios" })}>
          iPhone
        </Chip>
        <Chip
          on={state.sistema === "android"}
          href={searchHref(state, { sistema: state.sistema === "android" ? undefined : "android" })}
        >
          Android
        </Chip>
      </Group>

      <Group title="Para qué celular">
        {models.items.map((m) => (
          <Chip key={m.id} on={state.modelo === m.slug} href={searchHref(state, { modelo: state.modelo === m.slug ? undefined : m.slug })}>
            {m.name}
          </Chip>
        ))}
        {models.more && (
          <Link href="/mi-celu" className="inline-flex h-9 items-center px-2 text-[13px] font-semibold text-primary underline-offset-2 hover:underline">
            Buscar mi modelo
          </Link>
        )}
      </Group>

      <Group title="Categoría">
        {categories.map((c) => (
          // Cambiar de categoría quita el tipo: es de la categoría anterior.
          <Chip
            key={c}
            on={state.categoria === c}
            href={searchHref(state, { categoria: state.categoria === c ? undefined : c, subcategoria: undefined })}
          >
            {categoryMeta[c].label}
          </Chip>
        ))}
      </Group>

      {state.categoria && subcategories.length > 0 && (
        <Group title="Tipo">
          {subcategories.map((s) => (
            <Chip
              key={s.key}
              on={state.subcategoria === s.key}
              href={searchHref(state, { subcategoria: state.subcategoria === s.key ? undefined : s.key })}
            >
              {s.label}
            </Chip>
          ))}
        </Group>
      )}

      <Group title="Estado">
        <Chip on={state.condicion === "nuevo"} href={searchHref(state, { condicion: state.condicion === "nuevo" ? undefined : "nuevo" })}>
          Nuevo
        </Chip>
        <Chip
          on={state.condicion === "reacondicionado"}
          href={searchHref(state, { condicion: state.condicion === "reacondicionado" ? undefined : "reacondicionado" })}
        >
          Usado
        </Chip>
      </Group>

      <Group title="Calidad (accesorios)">
        {(Object.keys(qualityLabel) as (keyof typeof qualityLabel)[]).map((q) => (
          <Chip key={q} on={state.calidad === q} href={searchHref(state, { calidad: state.calidad === q ? undefined : q })}>
            {qualityLabel[q]}
          </Chip>
        ))}
      </Group>

      <Group title="Precio">
        {priceRanges.map((r) => {
          const on = state.min === r.min && state.max === r.max;
          return (
            <Chip key={r.label} on={on} href={searchHref(state, on ? { min: undefined, max: undefined } : { min: r.min, max: r.max })}>
              {r.label}
            </Chip>
          );
        })}
      </Group>

      <Link
        href={searchHref(state, { disponible: state.disponible ? undefined : true })}
        replace
        scroll={false}
        role="switch"
        aria-checked={!!state.disponible}
        className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3.5 py-3 text-sm font-semibold"
      >
        Solo productos disponibles
        <span
          className={cn(
            "relative h-6 w-10 shrink-0 rounded-full transition-colors",
            state.disponible ? "bg-primary" : "bg-muted-foreground/30",
          )}
          aria-hidden
        >
          <span
            className={cn(
              "absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]",
              state.disponible ? "left-[18px]" : "left-0.5",
            )}
          />
        </span>
      </Link>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[13px] font-bold">{title}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

function Chip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      replace
      scroll={false}
      aria-pressed={on}
      className={cn(
        "inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[13px] font-semibold transition-colors",
        on ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent",
      )}
    >
      {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
      {children}
    </Link>
  );
}
