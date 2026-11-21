"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, TrendingUp, X } from "lucide-react";
import { searchHref, type SearchState } from "@/lib/search-params";
import { cn } from "@/lib/utils";

/** Lo que más busca la gente en Colombia (docs/PALABRAS-CLAVE.md). */
const POPULAR = ["forro iphone", "vidrio templado", "control play 5", "cargador tipo c", "iphone reacondicionado", "samsung"];

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/**
 * Buscador con sugerencias (WEB-07): búsquedas populares cuando está vacío,
 * y modelos/productos que coinciden mientras se escribe. Navegable con teclado.
 */
export function SearchBox({
  state,
  suggestions,
  autoFocus,
}: {
  state: SearchState;
  /** Nombres de modelos y productos del catálogo. */
  suggestions: string[];
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(state.q ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const options = useMemo(() => {
    const v = normalize(value.trim());
    if (!v) return POPULAR;
    const words = v.split(/\s+/);
    return [...new Set(suggestions)]
      .filter((s) => words.every((w) => normalize(s).includes(w)))
      .sort((a, b) => Number(normalize(b).startsWith(v)) - Number(normalize(a).startsWith(v)))
      .slice(0, 6);
  }, [value, suggestions]);

  function go(q: string) {
    setOpen(false);
    setActive(-1);
    setValue(q);
    inputRef.current?.blur();
    router.push(searchHref(state, { q: q.trim() || undefined }));
  }

  const showList = open && options.length > 0;

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(active >= 0 && options[active] ? options[active] : value);
      }}
      className="relative"
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          placeholder="iPhone 13, forro, control play 5…"
          aria-label="Buscar productos"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)} // si ya tenía el foco (autoFocus), tocarlo también abre las sugerencias
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="h-12 w-full rounded-full border bg-card pr-12 pl-11 text-[15px] outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-3 focus:ring-ring/25 [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            aria-label="Borrar búsqueda"
            onClick={() => {
              setValue("");
              inputRef.current?.focus();
              if (state.q) router.replace(searchHref(state, { q: undefined }), { scroll: false });
            }}
            className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label={value.trim() ? "Sugerencias" : "Búsquedas populares"}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-xl border bg-popover py-1.5 shadow-lg"
        >
          {!value.trim() && (
            <li className="px-4 pt-1 pb-1.5 text-[11px] font-bold tracking-wider text-muted-foreground uppercase" aria-hidden>
              Lo más buscado
            </li>
          )}
          {options.map((o, i) => (
            <li
              key={o}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} // que el blur no cierre antes del clic
              onClick={() => go(o)}
              className={cn(
                "flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm",
                i === active ? "bg-accent text-accent-foreground" : "hover:bg-accent",
              )}
            >
              {value.trim() ? (
                <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              ) : (
                <TrendingUp className="size-4 shrink-0 text-primary" aria-hidden />
              )}
              {o}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
