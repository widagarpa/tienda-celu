"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { decideTradeInAction } from "@/app/retoma/actions";
import { TextField } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { formatCop } from "@/lib/format";
import { useSavedCustomer } from "@/lib/saved-customer";
import { useHydrated } from "@/lib/use-hydrated";

/** Aceptar o rechazar la oferta final. Se pide el WhatsApp para confirmar que es el dueño. */
export function TradeInDecision({ code, offerCop }: { code: string; offerCop: number }) {
  const router = useRouter();
  const saved = useSavedCustomer();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Botones activos solo cuando React ya tomó el control del formulario.
  const hydrated = useHydrated();

  function decide(accept: boolean, form: HTMLFormElement | null) {
    const whatsapp = form ? String(new FormData(form).get("whatsapp") ?? "") : "";
    setError(null);
    start(async () => {
      const r = await decideTradeInAction(code, { accept, whatsapp });
      if (r.ok) router.refresh();
      else setError(r.error.message);
    });
  }

  return (
    <form
      key={saved ? "s" : "v"}
      // method="post": si alguien envía antes de que cargue la página, el WhatsApp nunca queda en la URL.
      method="post"
      className="space-y-3 rounded-xl border-2 border-primary bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        decide(true, e.currentTarget);
      }}
    >
      <p className="font-bold">Te ofrecemos {formatCop(offerCop)} por tu equipo</p>
      <TextField
        name="whatsapp"
        label="Confirma tu WhatsApp"
        type="tel"
        inputMode="tel"
        placeholder="300 123 4567"
        defaultValue={saved?.whatsapp}
        error={error ?? undefined}
      />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || !hydrated} className="h-12 flex-1 rounded-full font-bold">
          {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : "Aceptar oferta"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending || !hydrated}
          className="h-12 rounded-full px-5"
          onClick={(e) => decide(false, e.currentTarget.form)}
        >
          No, gracias
        </Button>
      </div>
    </form>
  );
}
