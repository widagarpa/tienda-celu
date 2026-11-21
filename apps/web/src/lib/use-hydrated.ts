"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * false en el servidor y durante la hidratación; true ya en el navegador.
 * Sirve para mostrar un esqueleto en vez de "no tienes nada guardado" mientras
 * se lee localStorage (evita un parpadeo con información equivocada).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}
