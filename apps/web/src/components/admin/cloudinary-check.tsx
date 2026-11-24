"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, ImageUp, Loader2, TriangleAlert } from "lucide-react";
import { checkUploadsAction } from "@/actions/admin";

/** (API-08) "Probar conexión con Cloudinary": prueba las llaves sin subir nada. Solo admin. */
export function CloudinaryCheck() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const check = () =>
    start(async () => {
      const r = await checkUploadsAction();
      if (!r.ok) return setResult({ ok: false, text: r.error.message });
      const s = r.data;
      if (s.productImages && s.verified !== false) return setResult({ ok: true, text: "Conectado: ya se pueden subir fotos desde el panel." });
      if (s.productImages) return setResult({ ok: false, text: s.reason ?? "Cloudinary rechazó las llaves: revisa CLOUDINARY_URL en Railway." });
      setResult({ ok: false, text: s.reason ?? "Falta poner CLOUDINARY_URL en la API (Railway). Mientras tanto, las fotos van por link." });
    });

  return (
    <div className="mt-4 rounded-xl border bg-card p-4">
      <p className="flex items-center gap-2 text-[14px] font-semibold">
        <ImageUp className="size-4 text-muted-foreground" aria-hidden /> Fotos de producto (Cloudinary)
      </p>
      <button
        type="button"
        onClick={check}
        disabled={pending}
        className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-secondary text-sm font-semibold hover:bg-accent disabled:opacity-70"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Probar conexión
      </button>
      {result && (
        <p role="status" className={`mt-2 flex gap-2 text-[13px] ${result.ok ? "text-success" : "text-destructive"}`}>
          {result.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {result.text}
        </p>
      )}
    </div>
  );
}
