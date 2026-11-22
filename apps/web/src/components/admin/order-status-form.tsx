"use client";

import { useState } from "react";
import type { OrderStatus } from "@tienda-celu/contracts";
import { updateOrderStatusAction } from "@/actions/admin";
import { inputClass, Label } from "@/components/form/fields";
import { orderStatusText } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

const NOTE_HINT: Partial<Record<OrderStatus, string>> = {
  enviado: "Ej.: Guía Servientrega 123456789",
  cancelado: "Motivo (el cliente lo ve en el rastreo)",
};

/** Cambiar el estado del pedido. Solo muestra los estados que permite la API. */
export function OrderStatusForm({ code, current, next, pickup }: { code: string; current: OrderStatus; next: OrderStatus[]; pickup: boolean }) {
  const fallback = next.find((s) => s !== "cancelado") ?? next[0];
  const [picked, setStatus] = useState<OrderStatus | undefined>(fallback);
  // Tras guardar, la página se refresca y cambian los estados posibles.
  const status = picked && next.includes(picked) ? picked : fallback;
  const { run, pending, error, done } = useAdminAction();

  if (next.length === 0) {
    return (
      <p className="rounded-xl border bg-card p-4 text-[13.5px] text-muted-foreground">
        Este pedido está <strong className="text-foreground">{orderStatusText(current, pickup).toLowerCase()}</strong>: ya no cambia de estado.
      </p>
    );
  }

  return (
    <form
      method="post"
      className="space-y-3 rounded-xl border bg-card p-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!status) return;
        const note = String(new FormData(ev.currentTarget).get("note") ?? "").trim();
        if (status === "cancelado" && !confirm("¿Cancelar el pedido? Las unidades vuelven al inventario.")) return;
        run(() => updateOrderStatusAction(code, { status, note: note || undefined }), {
          success: `Listo: ${orderStatusText(status, pickup).toLowerCase()}.`,
          onOk: () => (ev.target as HTMLFormElement).reset(),
        });
      }}
    >
      <p className="text-[15px] font-bold">Cambiar estado</p>
      <div role="radiogroup" aria-label="Nuevo estado" className="flex flex-wrap gap-2">
        {next.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={status === s}
            onClick={() => setStatus(s)}
            className={cn(
              "min-h-10 rounded-full px-4 text-[13px] font-semibold transition-colors",
              status === s
                ? s === "cancelado"
                  ? "bg-destructive text-white"
                  : "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-accent",
            )}
          >
            {orderStatusText(s, pickup)}
          </button>
        ))}
      </div>
      <div>
        <Label htmlFor="note" optional>
          Nota para el cliente
        </Label>
        <input id="note" name="note" maxLength={200} placeholder={
            pickup && status === "enviado" ? "Ej.: ya puedes pasar por él" : ((status && NOTE_HINT[status]) ?? "Se ve en el rastreo del pedido")
          } className={inputClass} />
      </div>
      <FormMessage error={error} done={done} />
      <SubmitButton pending={pending} variant={status === "cancelado" ? "danger" : "primary"} className="w-full">
        Guardar estado
      </SubmitButton>
    </form>
  );
}
