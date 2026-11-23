/**
 * El contrato (esquemas zod) pesa unos 36 KB comprimido. Los formularios del navegador solo lo usan
 * al enviar, así que se descarga aparte, cuando el navegador está libre, y no en el JavaScript con
 * el que arranca la página. En el servidor se importa directo de "@tienda-celu/contracts".
 */
export type Contracts = typeof import("@tienda-celu/contracts");

let loaded: Contracts | undefined;
let pending: Promise<Contracts> | undefined;

/** Descarga el contrato una sola vez. Si falla (sin señal), el siguiente intento lo vuelve a pedir. */
export function loadContracts(): Promise<Contracts> {
  pending ??= import("@tienda-celu/contracts").then(
    (m) => (loaded = m),
    (e: unknown) => {
      pending = undefined;
      throw e;
    },
  );
  return pending;
}

/** El contrato si ya llegó: así la validación al enviar sigue siendo instantánea. */
export function loadedContracts(): Contracts | undefined {
  return loaded;
}

/** Pide el contrato cuando el navegador esté libre, después de mostrar la página. */
export function preloadContracts(): void {
  if (loaded || typeof window === "undefined") return;
  const start = () => void loadContracts().catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 3000 });
  else setTimeout(start, 300);
}
