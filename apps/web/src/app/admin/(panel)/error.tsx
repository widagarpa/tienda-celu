"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";

/** Error al cargar una pantalla del panel (API caída, sin permiso…). */
export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
        <TriangleAlert className="size-7" aria-hidden />
      </span>
      <h1 className="text-lg font-bold">No pudimos cargar esta pantalla</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {process.env.NODE_ENV === "development" ? error.message : "Revisa la conexión con la API e inténtalo de nuevo."}
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-1 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground"
      >
        <RefreshCw className="size-4" aria-hidden /> Reintentar
      </button>
    </div>
  );
}
