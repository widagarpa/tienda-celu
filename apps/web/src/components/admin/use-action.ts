"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Result } from "@/lib/api/types";

/**
 * Ejecuta una Server Action del panel: estado "guardando", error en español y
 * refresco de la página al terminar bien (para ver los datos nuevos).
 */
export function useAdminAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function run<T>(fn: () => Promise<Result<T>>, opts: { success?: string; onOk?: (data: T) => void; refresh?: boolean } = {}) {
    setError(null);
    setDone(null);
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) {
          setError(r.error.message);
          return;
        }
        if (opts.success) setDone(opts.success);
        opts.onOk?.(r.data);
        if (opts.refresh !== false) router.refresh();
      } catch (e) {
        // Las redirecciones (sesión vencida) no son errores: Next las maneja.
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
        setError("No pudimos guardar. Revisa tu conexión e inténtalo de nuevo.");
      }
    });
  }

  return { run, pending, error, done, setError };
}
