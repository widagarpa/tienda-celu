"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { normalizeOrderCode } from "@/lib/order-code";

/** Formulario "Escribe tu código de pedido" (WEB-12). */
export function TrackForm({ defaultValue = "" }: { defaultValue?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const code = normalizeOrderCode(value);
        if (!code) {
          setError("El código tiene 6 letras o números después de TC-, por ejemplo TC-UZ6XJR.");
          return;
        }
        setError(null);
        router.push(`/pedido/${code}`);
      }}
      className="space-y-3"
      noValidate
    >
      <label htmlFor="codigo" className="block text-sm font-semibold">
        Código del pedido
      </label>
      <div className="flex gap-2">
        <input
          id="codigo"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="TC-UZ6XJR"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error ? "codigo-error" : "codigo-ayuda"}
          className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-card px-4 font-mono text-[16px] tracking-wider uppercase outline-none placeholder:text-muted-foreground/60 focus:border-primary focus:ring-3 focus:ring-ring/25 aria-invalid:border-destructive"
        />
        <Button type="submit" className="h-12 rounded-lg px-5 font-bold">
          <PackageSearch className="size-5" aria-hidden /> Ver
        </Button>
      </div>
      {error ? (
        <p id="codigo-error" className="text-[13px] font-semibold text-destructive">
          {error}
        </p>
      ) : (
        <p id="codigo-ayuda" className="text-[13px] text-muted-foreground">
          Lo encuentras en la confirmación de tu compra y en el mensaje de WhatsApp.
        </p>
      )}
    </form>
  );
}
