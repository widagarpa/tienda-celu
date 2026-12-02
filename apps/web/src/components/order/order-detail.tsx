"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Lock } from "lucide-react";
import type { OrderTracking } from "@tienda-celu/contracts";
import { trackOrderDetailAction } from "@/actions/order";
import { FieldError, Label, inputClass } from "@/components/form/fields";
import { formatCop } from "@/lib/format";
import { useSavedCustomer } from "@/lib/saved-customer";

/**
 * (0.15.0) Productos, total, ciudad y notas del pedido: la API solo los da con el WhatsApp del pedido.
 * Si el navegador recuerda el WhatsApp de la última compra, se intenta solo con ese.
 */
export function OrderDetail({ code, initial }: { code: string; initial?: OrderTracking }) {
  const saved = useSavedCustomer();
  const [detail, setDetail] = useState<OrderTracking | undefined>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const triedSaved = useRef(false);

  const load = (whatsapp: string, quiet = false) =>
    start(async () => {
      try {
        const r = await trackOrderDetailAction(code, whatsapp);
        if (r.ok) setDetail(r.data);
        else if (!quiet) setError(r.error.message);
      } catch {
        if (!quiet) setError("Se cortó la conexión. Inténtalo de nuevo.");
      }
    });

  useEffect(() => {
    if (detail || triedSaved.current || !saved?.whatsapp) return;
    triedSaved.current = true;
    load(saved.whatsapp, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo una vez, cuando aparece el WhatsApp guardado
  }, [saved?.whatsapp, detail]);

  if (detail?.items) return <DetailCard order={detail} />;

  return (
    <form
      className="space-y-3 rounded-xl border bg-card p-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        setError(null);
        load(String(new FormData(ev.currentTarget).get("whatsapp") ?? ""));
      }}
    >
      <div className="flex gap-2.5">
        <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-sm">
          <span className="font-bold">Productos y total</span>
          <br />
          <span className="text-muted-foreground">Para verlos, escribe el WhatsApp con el que hiciste el pedido.</span>
        </p>
      </div>
      <div>
        <Label htmlFor="detail-whatsapp">WhatsApp del pedido</Label>
        <input
          id="detail-whatsapp"
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          defaultValue={saved?.whatsapp}
          key={saved?.whatsapp ?? "vacio"}
          placeholder="300 123 4567"
          aria-describedby="detail-error"
          className={inputClass}
        />
      </div>
      <FieldError id="detail-error" message={error ?? undefined} />
      <button
        type="submit"
        disabled={pending}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-bold text-primary-foreground disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Ver mi pedido
      </button>
    </form>
  );
}

function DetailCard({ order }: { order: OrderTracking }) {
  // Notas de la tienda (ej. "Guía Servientrega 123456"); la del primer paso es automática ("Pedido creado…").
  const notes = order.statusHistory.slice(1).filter((h) => h.note);
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm font-bold">Productos</p>
      <ul className="mt-2 space-y-1 text-[13.5px]">
        {order.items?.map((i, idx) => (
          <li key={idx}>
            {i.quantity} × {i.productName} <span className="text-muted-foreground">({i.variantLabel})</span>
          </li>
        ))}
      </ul>
      {order.totalCop !== undefined && (
        <p className="mt-3 border-t pt-2 text-sm">
          Total <span className="font-extrabold">{formatCop(order.totalCop)}</span>
        </p>
      )}
      {order.city && order.fulfillmentMethod !== "recoger_en_tienda" && (
        <p className="mt-1 text-sm text-muted-foreground">Envío a {order.city}</p>
      )}
      {notes.length > 0 && (
        <div className="mt-3 border-t pt-2">
          <p className="text-sm font-bold">Notas de la tienda</p>
          <ul className="mt-1 space-y-1 text-[13px]">
            {notes.map((h, idx) => (
              <li key={idx}>{h.note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
