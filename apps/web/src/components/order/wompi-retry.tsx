"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { retryWompiPaymentAction } from "@/actions/order";
import { FieldError, Label, inputClass } from "@/components/form/fields";
import { useSavedCustomer } from "@/lib/saved-customer";

/** API-11: pedir un link de pago nuevo de Wompi. Pide el WhatsApp del pedido para confirmar que es el cliente. */
export function WompiRetry({ code, label }: { code: string; label: string }) {
  const saved = useSavedCustomer();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [leaving, setLeaving] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        const whatsapp = String(new FormData(ev.currentTarget).get("whatsapp") ?? "");
        setError(null);
        start(async () => {
          try {
            const r = await retryWompiPaymentAction(code, whatsapp);
            if (!r.ok) return setError(r.error.message);
            setLeaving(true);
            window.location.assign(r.data.redirectUrl);
          } catch {
            setError("Se cortó la conexión. Inténtalo de nuevo.");
          }
        });
      }}
    >
      <div>
        <Label htmlFor="retry-whatsapp">WhatsApp con el que hiciste el pedido</Label>
        <input
          id="retry-whatsapp"
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          defaultValue={saved?.whatsapp}
          key={saved?.whatsapp ?? "vacio"}
          placeholder="300 123 4567"
          aria-describedby="retry-error"
          className={inputClass}
        />
      </div>
      <FieldError id="retry-error" message={error ?? undefined} />
      <button
        type="submit"
        disabled={pending || leaving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-cta text-[19px] font-bold text-cta-foreground disabled:opacity-60"
      >
        {pending || leaving ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
        {leaving ? "Abriendo el pago…" : label}
      </button>
    </form>
  );
}
