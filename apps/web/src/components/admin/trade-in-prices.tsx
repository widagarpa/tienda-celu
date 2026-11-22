"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { PhoneModel, TradeInPriceRow } from "@tienda-celu/contracts";
import { setTradeInPricesAction } from "@/actions/admin";
import { inputClass, selectClass } from "@/components/form/fields";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

type Storage = { storageGb: number; baseValueCop: number; isActive: boolean; newPriceCop?: number };

const money = (n: number | undefined) => (n ? n.toLocaleString("es-CO") : "");
const digits = (v: string) => Number(v.replace(/\D/g, "")) || 0;

/** Tabla de precios de retoma: un bloque por modelo, editable por el admin. */
export function TradeInPrices({
  rows,
  phoneModels,
  canEdit,
  discountPct,
}: {
  rows: TradeInPriceRow[];
  phoneModels: PhoneModel[];
  canEdit: boolean;
  /** % que se le quita al precio nuevo para el valor máximo (regla 0.6.0, por defecto 35). */
  discountPct: number;
}) {
  const [filter, setFilter] = useState("");
  const [added, setAdded] = useState<TradeInPriceRow[]>([]);
  const all = useMemo(() => [...added.filter((a) => !rows.some((r) => r.phoneModelId === a.phoneModelId)), ...rows], [rows, added]);
  const missing = phoneModels.filter((m) => !all.some((r) => r.phoneModelId === m.id));
  const f = filter.trim().toLowerCase();
  const shown = f ? all.filter((r) => `${r.brand} ${r.modelName}`.toLowerCase().includes(f)) : all;

  return (
    <div className="space-y-3">
      <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar modelo" aria-label="Buscar modelo" className={inputClass} />

      {canEdit && missing.length > 0 && (
        <div className="flex gap-2">
          <select
            aria-label="Agregar modelo a la retoma"
            className={selectClass}
            value=""
            onChange={(e) => {
              const m = phoneModels.find((x) => x.id === e.target.value);
              if (m) setAdded([{ phoneModelId: m.id, modelName: m.name, brand: m.brand, storages: [] }, ...added]);
            }}
          >
            <option value="">+ Recibir otro modelo…</option>
            {missing.map((m) => (
              <option key={m.id} value={m.id}>
                {m.brand} {m.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {shown.length === 0 && <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">No hay modelos con ese nombre.</p>}
      {shown.map((r) => (
        <ModelPrices key={r.phoneModelId} row={r} canEdit={canEdit} discountPct={discountPct} />
      ))}
    </div>
  );
}

function ModelPrices({ row, canEdit, discountPct }: { row: TradeInPriceRow; canEdit: boolean; discountPct: number }) {
  const baseFrom = (newPrice: number) => Math.floor((newPrice * (100 - discountPct)) / 100 / 10_000) * 10_000;
  const [storages, setStorages] = useState<Storage[]>(row.storages.length ? row.storages : [{ storageGb: 128, baseValueCop: 0, isActive: true }]);
  const [dirty, setDirty] = useState(row.storages.length === 0);
  const { run, pending, error, done } = useAdminAction();
  const update = (i: number, patch: Partial<Storage>) => {
    setStorages(storages.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    setDirty(true);
  };

  return (
    <form
      method="post"
      className="rounded-xl border bg-card p-3.5"
      onSubmit={(ev) => {
        ev.preventDefault();
        run(() => setTradeInPricesAction(row.phoneModelId, { storages }), {
          success: "Precios guardados.",
          onOk: () => setDirty(false),
        });
      }}
    >
      <p className="mb-2 font-semibold">
        {row.modelName} <span className="text-[12.5px] font-normal text-muted-foreground">{row.brand}</span>
      </p>
      <ul className="space-y-2">
        {storages.map((s, i) => (
          <li key={i} className={cn("rounded-lg border bg-background p-2.5", !s.isActive && "opacity-60")}>
            {canEdit ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`gb-${row.phoneModelId}-${i}`}>
                    Capacidad en GB
                  </label>
                  <select
                    id={`gb-${row.phoneModelId}-${i}`}
                    value={s.storageGb}
                    onChange={(e) => update(i, { storageGb: Number(e.target.value) })}
                    className={cn(selectClass, "h-10 w-28 shrink-0")}
                  >
                    {[32, 64, 128, 256, 512, 1024].map((gb) => (
                      <option key={gb} value={gb}>
                        {gb >= 1024 ? "1 TB" : `${gb} GB`}
                      </option>
                    ))}
                  </select>
                  <label className="flex flex-1 items-center gap-1.5 text-[12.5px] font-semibold">
                    <input type="checkbox" checked={s.isActive} onChange={(e) => update(i, { isActive: e.target.checked })} className="size-4.5 accent-primary" />
                    Se recibe
                  </label>
                  {storages.length > 1 && (
                    <button
                      type="button"
                      aria-label="Quitar capacidad"
                      onClick={() => {
                        setStorages(storages.filter((_, j) => j !== i));
                        setDirty(true);
                      }}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor={`new-${row.phoneModelId}-${i}`} className="mb-1 block text-[11.5px] font-semibold text-muted-foreground">
                      Precio nuevo
                    </label>
                    <input
                      id={`new-${row.phoneModelId}-${i}`}
                      inputMode="numeric"
                      value={money(s.newPriceCop)}
                      onChange={(e) => {
                        const n = digits(e.target.value);
                        update(i, { newPriceCop: n || undefined, ...(n ? { baseValueCop: baseFrom(n) } : {}) });
                      }}
                      placeholder="Ej. 2.600.000"
                      className={cn(inputClass, "h-10 tabular-nums")}
                    />
                  </div>
                  <div>
                    <label htmlFor={`val-${row.phoneModelId}-${i}`} className="mb-1 block text-[11.5px] font-semibold text-muted-foreground">
                      Pagamos hasta ({100 - discountPct} %)
                    </label>
                    <input
                      id={`val-${row.phoneModelId}-${i}`}
                      inputMode="numeric"
                      value={money(s.baseValueCop)}
                      onChange={(e) => update(i, { baseValueCop: digits(e.target.value) })}
                      readOnly={!!s.newPriceCop}
                      placeholder="Valor"
                      className={cn(inputClass, "h-10 tabular-nums", s.newPriceCop && "bg-muted text-muted-foreground")}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="flex w-full justify-between text-[13.5px]">
                <span>{s.storageGb >= 1024 ? "1 TB" : `${s.storageGb} GB`}</span>
                <span className="text-right font-semibold">
                  {s.isActive ? formatCop(s.baseValueCop) : "No se recibe"}
                  {s.newPriceCop ? <span className="block text-[11.5px] font-normal text-muted-foreground">nuevo {formatCop(s.newPriceCop)}</span> : null}
                </span>
              </p>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="mt-2 space-y-2">
          <button
            type="button"
            onClick={() => {
              const used = new Set(storages.map((s) => s.storageGb));
              const nextGb = [64, 128, 256, 512, 1024].find((g) => !used.has(g)) ?? 128;
              setStorages([...storages, { storageGb: nextGb, baseValueCop: 0, isActive: true }]);
              setDirty(true);
            }}
            className="inline-flex h-9 items-center gap-1 text-[13px] font-semibold text-primary"
          >
            <Plus className="size-4" aria-hidden /> Capacidad
          </button>
          <FormMessage error={error} done={dirty ? null : done} />
          {dirty && (
            <SubmitButton pending={pending} className="h-11 w-full">
              Guardar {row.modelName}
            </SubmitButton>
          )}
        </div>
      )}
    </form>
  );
}
