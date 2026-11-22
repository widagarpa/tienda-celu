"use client";

import { useState } from "react";
import type { TradeInStatus } from "@tienda-celu/contracts";
import { updateTradeInAction } from "@/actions/admin";
import { Label, inputClass } from "@/components/form/fields";
import { tradeInStatusLabel } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton, intField } from "./form-bits";
import { useAdminAction } from "./use-action";

/**
 * Oferta final y cambios de estado de una retoma. Poner la oferta la pasa a "oferta enviada"
 * y el cliente la ve en /retoma/RT-… para aceptarla o rechazarla.
 */
export function TradeInUpdateForm({
  code,
  status,
  next,
  estimateCop,
  finalOfferCop,
  imeiClear,
}: {
  code: string;
  status: TradeInStatus;
  next: TradeInStatus[];
  estimateCop: number;
  finalOfferCop?: number;
  /** El IMEI se revisó en IMEI Colombia y no tiene reporte (la API exige esto para completar). */
  imeiClear: boolean;
}) {
  const canOffer = next.includes("oferta_enviada") || status === "oferta_enviada";
  const others: TradeInStatus[] = next.filter((s) => s !== "oferta_enviada");
  const [picked, setPicked] = useState<TradeInStatus | null>(null);
  // Con una sola opción posible, ya queda elegida.
  const target = picked && others.includes(picked) ? picked : others.length === 1 ? others[0] : null;
  const offer = useAdminAction();
  const change = useAdminAction();
  const blockedByImei = target === "completada" && !imeiClear;

  if (!canOffer && others.length === 0) {
    return (
      <p className="rounded-xl border bg-card p-4 text-[13.5px] text-muted-foreground">
        Esta retoma está <strong className="text-foreground">{tradeInStatusLabel[status].toLowerCase()}</strong>: ya no cambia de estado.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {canOffer && (
        <form
          method="post"
          className="space-y-3 rounded-xl border bg-card p-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            const fd = new FormData(ev.currentTarget);
            const value = intField(fd, "finalOfferCop");
            const note = String(fd.get("offerNote") ?? "").trim();
            if (value === undefined) return offer.setError("Escribe el valor de la oferta.");
            offer.run(() => updateTradeInAction(code, { finalOfferCop: value, note: note || undefined }), {
              success: `Oferta de ${formatCop(value)} enviada. El cliente la ve con su código.`,
            });
          }}
        >
          <p className="text-[15px] font-bold">{finalOfferCop !== undefined ? "Cambiar la oferta final" : "Oferta final"}</p>
          <div>
            <Label htmlFor="finalOfferCop">Valor que le pagamos</Label>
            <input
              id="finalOfferCop"
              name="finalOfferCop"
              inputMode="numeric"
              required
              defaultValue={finalOfferCop}
              placeholder={`Estimado: ${formatCop(estimateCop)}`}
              className={inputClass}
            />
          </div>
          <div>
            <Label htmlFor="offerNote" optional>
              Nota para el cliente
            </Label>
            <input id="offerNote" name="offerNote" maxLength={300} placeholder="Ej.: la batería está en 78 %" className={inputClass} />
          </div>
          <FormMessage error={offer.error} done={offer.done} />
          <SubmitButton pending={offer.pending} className="w-full">
            Enviar oferta
          </SubmitButton>
        </form>
      )}

      {others.length > 0 && (
        <form
          method="post"
          className="space-y-3 rounded-xl border bg-card p-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!target) return change.setError("Elige el nuevo estado.");
            const note = String(new FormData(ev.currentTarget).get("statusNote") ?? "").trim();
            change.run(() => updateTradeInAction(code, { status: target, note: note || undefined }), {
              success: `Listo: ${tradeInStatusLabel[target].toLowerCase()}.`,
              onOk: () => setPicked(null),
            });
          }}
        >
          <p className="text-[15px] font-bold">Cambiar estado</p>
          <div role="radiogroup" aria-label="Nuevo estado" className="flex flex-wrap gap-2">
            {others.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={target === s}
                onClick={() => setPicked(s)}
                className={cn(
                  "min-h-10 rounded-full px-4 text-[13px] font-semibold",
                  target === s
                    ? s === "cancelada" || s === "rechazada"
                      ? "bg-destructive text-white"
                      : "bg-primary text-primary-foreground"
                    : "bg-secondary hover:bg-accent",
                )}
              >
                {tradeInStatusLabel[s]}
              </button>
            ))}
          </div>
          <div>
            <Label htmlFor="statusNote" optional>
              Nota
            </Label>
            <input id="statusNote" name="statusNote" maxLength={300} className={inputClass} />
          </div>
          {blockedByImei && (
            <p role="alert" className="rounded-lg bg-amber-100 px-3 py-2 text-[13px] font-semibold text-amber-950 dark:bg-amber-500/15 dark:text-amber-100">
              Para completarla, primero revisa el IMEI en IMEI Colombia y márcalo como “Sin reporte” (arriba).
            </p>
          )}
          <FormMessage error={change.error} done={change.done} />
          <SubmitButton pending={change.pending} disabled={blockedByImei} variant="secondary" className="w-full">
            Guardar estado
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
