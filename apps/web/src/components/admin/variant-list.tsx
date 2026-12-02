"use client";

import { useState } from "react";
import { Pencil, Plus, Boxes } from "lucide-react";
import type { AdminVariant } from "@tienda-celu/contracts";
import { createVariantAction, updateVariantAction } from "@/actions/admin";
import { conditionText } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { StockAdjust } from "./stock-adjust";
import { useAdminAction } from "./use-action";
import { VariantFields, readVariant } from "./variant-fields";

type Open = { id: string; panel: "editar" | "stock" } | null;

/** Variantes de un producto: precio, condición, stock y alertas. */
type Uploads = { enabled: boolean; reason?: string };

export function VariantList({
  productId,
  variants,
  canEdit,
  uploads,
}: {
  productId: string;
  variants: AdminVariant[];
  canEdit: boolean;
  uploads: Uploads;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [adding, setAdding] = useState(false);
  const toggle = (id: string, panel: "editar" | "stock") =>
    setOpen((o) => (o?.id === id && o.panel === panel ? null : { id, panel }));

  return (
    <section className="space-y-2">
      <h2 className="text-[15px] font-bold">Variantes ({variants.length})</h2>
      {variants.map((v) => {
        const isOpen = open?.id === v.id;
        return (
          <article key={v.id} className={cn("rounded-xl border bg-card", !v.isActive && "opacity-70")}>
            <div className="p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{v.label}</p>
                  <p className="text-[12.5px] text-muted-foreground">
                    {conditionText(v.condition)} · <span className="font-mono">{v.sku}</span>
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-extrabold">{formatCop(v.priceCop)}</p>
                  {v.compareAtPriceCop && <p className="text-[12px] text-muted-foreground line-through">{formatCop(v.compareAtPriceCop)}</p>}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-bold">
                <span className={cn("rounded-full px-2.5 py-1", v.isLowStock ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" : "bg-secondary")}>
                  {v.stock} {v.stock === 1 ? "unidad" : "unidades"}
                  {v.isLowStock && " · ¡pocas!"}
                </span>
                {!v.isActive && <span className="rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">No está a la venta</span>}
                {v.images.length > 0 && (
                  <span className="rounded-full bg-secondary px-2.5 py-1">
                    {v.images.length} {v.images.length === 1 ? "foto propia" : "fotos propias"}
                  </span>
                )}
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    onClick={() => toggle(v.id, "stock")}
                    aria-expanded={isOpen && open.panel === "stock"}
                    className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-primary hover:bg-accent"
                  >
                    <Boxes className="size-4" aria-hidden /> Stock
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => toggle(v.id, "editar")}
                      aria-expanded={isOpen && open.panel === "editar"}
                      className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-primary hover:bg-accent"
                    >
                      <Pencil className="size-4" aria-hidden /> Editar
                    </button>
                  )}
                </span>
              </div>
            </div>
            {isOpen && (
              <div className="border-t p-3.5">
                {open.panel === "stock" ? (
                  <StockAdjust variantId={v.id} stock={v.stock} />
                ) : (
                  <VariantForm variant={v} productId={productId} uploads={uploads} onDone={() => setOpen(null)} />
                )}
              </div>
            )}
          </article>
        );
      })}

      {canEdit &&
        (adding ? (
          <div className="rounded-xl border bg-card p-3.5">
            <p className="mb-2 text-[13px] font-bold text-muted-foreground">Nueva variante</p>
            <VariantForm productId={productId} uploads={uploads} onDone={() => setAdding(false)} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed text-sm font-semibold text-primary hover:bg-accent"
          >
            <Plus className="size-4" aria-hidden /> Agregar variante
          </button>
        ))}
    </section>
  );
}

function VariantForm({
  variant,
  productId,
  uploads,
  onDone,
}: {
  variant?: AdminVariant;
  productId: string;
  uploads: Uploads;
  onDone: () => void;
}) {
  const mode = variant ? "edit" : "create";
  const { run, pending, error } = useAdminAction();
  return (
    <form
      method="post"
      className="space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = readVariant(new FormData(ev.currentTarget), "", mode);
        run(() => (variant ? updateVariantAction(variant.id, data) : createVariantAction(productId, data)), { onOk: onDone });
      }}
    >
      <VariantFields variant={variant} mode={mode} uploads={uploads} />
      <FormMessage error={error} />
      <div className="flex gap-2">
        <button type="button" onClick={onDone} className="h-12 flex-1 rounded-lg bg-secondary text-[15px] font-semibold hover:bg-accent">
          Cancelar
        </button>
        <SubmitButton pending={pending} className="flex-[2]">
          {variant ? "Guardar variante" : "Agregar"}
        </SubmitButton>
      </div>
    </form>
  );
}
