"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { InventoryMovement } from "@tienda-celu/contracts";
import { adjustStockAction, listMovementsAction } from "@/actions/admin";
import { inputClass, Label } from "@/components/form/fields";
import { formatDateTime } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

const REASON: Record<InventoryMovement["reason"], string> = {
  venta: "Venta",
  cancelacion: "Pedido cancelado",
  ajuste: "Ajuste",
  ingreso: "Llegó mercancía",
};

/** Sumar o restar unidades (con motivo) y ver los últimos movimientos. Lo pueden usar admin y staff. */
export function StockAdjust({ variantId, stock }: { variantId: string; stock: number }) {
  const [delta, setDelta] = useState(1);
  const [reason, setReason] = useState<"ingreso" | "ajuste">("ingreso");
  const [moves, setMoves] = useState<InventoryMovement[] | null>(null);
  const { run, pending, error, done } = useAdminAction();
  const history = useAdminAction();

  const after = stock + delta;

  return (
    <div className="space-y-3">
      <form
        method="post"
        className="space-y-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const note = String(new FormData(ev.currentTarget).get("note") ?? "").trim();
          run(() => adjustStockAction(variantId, { delta, reason, note: note || undefined }), {
            success: `Stock actualizado: ${after} ${after === 1 ? "unidad" : "unidades"}.`,
            onOk: () => {
              setDelta(1);
              setMoves(null);
            },
          });
        }}
      >
        <div role="radiogroup" aria-label="Motivo" className="flex gap-2">
          {(["ingreso", "ajuste"] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              className={cn(
                "min-h-10 flex-1 rounded-full px-3 text-[13px] font-semibold",
                reason === r ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent",
              )}
            >
              {r === "ingreso" ? "Llegó mercancía" : "Ajuste / conteo"}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Restar una"
              onClick={() => setDelta((d) => (d - 1 === 0 ? -1 : Math.max(d - 1, -stock)))}
              className="grid size-11 place-items-center rounded-full bg-secondary hover:bg-accent"
            >
              <Minus className="size-5" aria-hidden />
            </button>
            <span className={cn("w-14 text-center text-xl font-extrabold tabular-nums", delta < 0 ? "text-destructive" : "text-success")}>
              {delta > 0 ? `+${delta}` : delta}
            </span>
            <button
              type="button"
              aria-label="Sumar una"
              onClick={() => setDelta((d) => (d + 1 === 0 ? 1 : d + 1))}
              className="grid size-11 place-items-center rounded-full bg-secondary hover:bg-accent"
            >
              <Plus className="size-5" aria-hidden />
            </button>
          </div>
          <p className="text-right text-[13px] text-muted-foreground">
            Quedan <strong className="text-foreground">{after}</strong>
          </p>
        </div>
        <div>
          <Label htmlFor={`note-${variantId}`} optional>
            Nota
          </Label>
          <input id={`note-${variantId}`} name="note" maxLength={200} placeholder={reason === "ingreso" ? "Proveedor, factura…" : "Ej.: unidad dañada"} className={inputClass} />
        </div>
        <FormMessage error={error} done={done} />
        <SubmitButton pending={pending} className="w-full" disabled={after < 0}>
          Guardar ajuste
        </SubmitButton>
      </form>

      <div className="border-t pt-2">
        {moves === null ? (
          <button
            type="button"
            disabled={history.pending}
            onClick={() => history.run(() => listMovementsAction(variantId), { refresh: false, onOk: setMoves })}
            className="h-10 text-[13px] font-semibold text-primary"
          >
            {history.pending ? "Cargando…" : "Ver movimientos"}
          </button>
        ) : moves.length === 0 ? (
          <p className="py-2 text-[13px] text-muted-foreground">Sin movimientos todavía.</p>
        ) : (
          <ul className="divide-y text-[13px]">
            {moves.slice(0, 15).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="font-semibold">{REASON[m.reason]}</span>
                  {m.orderCode && <span className="font-mono"> · {m.orderCode}</span>}
                  {m.note && <span className="block truncate text-muted-foreground">{m.note}</span>}
                  <span className="block text-[12px] text-muted-foreground">{formatDateTime(m.at)}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className={cn("font-bold", m.delta < 0 ? "text-destructive" : "text-success")}>{m.delta > 0 ? `+${m.delta}` : m.delta}</span>
                  <span className="block text-[12px] text-muted-foreground">quedan {m.stockAfter}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <FormMessage error={history.error} />
      </div>
    </div>
  );
}
