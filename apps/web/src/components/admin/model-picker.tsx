"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import type { PhoneModel } from "@tienda-celu/contracts";
import { inputClass } from "@/components/form/fields";

/**
 * Elegir modelos de celular compatibles (estuches, vidrios…). Sin ninguno, un cargador o unos audífonos
 * (categoría universal) le sirven a todos; un estuche o un vidrio no sale en "¿Cuál es tu celular?",
 * como el estuche de un control o de unos audífonos.
 */
export function ModelPicker({
  models,
  selected,
  onChange,
  disabled,
  universal,
}: {
  models: PhoneModel[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  universal?: boolean;
}) {
  const [filter, setFilter] = useState("");
  const byId = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const list = f
      ? models.filter((m) => `${m.brand} ${m.name} ${m.aliases.join(" ")}`.toLowerCase().includes(f))
      : models;
    const map = new Map<string, PhoneModel[]>();
    for (const m of list) map.set(m.brand, [...(map.get(m.brand) ?? []), m]);
    return [...map.entries()];
  }, [models, filter]);

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">
        Celulares compatibles{" "}
        <span className="font-normal text-muted-foreground">
          (
          {selected.length > 0
            ? selected.length
            : universal
              ? "ninguno = sirve para todos"
              : "ninguno = no es para un celular, como el estuche de un control o de audífonos"}
          )
        </span>
      </p>
      {selected.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {selected.map((id) => (
            <li key={id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => toggle(id)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-accent pr-2 pl-3 text-[12.5px] font-semibold text-accent-foreground"
                aria-label={`Quitar ${byId.get(id)?.name ?? id}`}
              >
                {byId.get(id)?.name ?? id} <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Buscar modelo (ej. A55, iPhone 13)"
            aria-label="Buscar modelo"
            className={inputClass}
          />
          <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border bg-background p-2">
            {groups.length === 0 && <p className="p-2 text-[13px] text-muted-foreground">No hay modelos con ese nombre.</p>}
            {groups.map(([brand, list]) => (
              <fieldset key={brand} className="mb-2 last:mb-0">
                <legend className="px-1 text-[11.5px] font-bold tracking-wider text-muted-foreground uppercase">{brand}</legend>
                <div className="grid grid-cols-2 gap-x-2">
                  {list.map((m) => (
                    <label key={m.id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-1 text-[13.5px] hover:bg-accent">
                      <input type="checkbox" checked={selected.includes(m.id)} onChange={() => toggle(m.id)} className="size-4.5 accent-primary" />
                      {m.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
