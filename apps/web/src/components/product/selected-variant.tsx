"use client";

import { createContext, use, useState, type ReactNode } from "react";

type State = readonly [string, (id: string) => void];

const SelectedVariant = createContext<State | null>(null);

/** Variante elegida en la ficha: la comparten la galería (sus fotos) y el panel de compra (WEB-06). */
export function SelectedVariantProvider({ initial, children }: { initial: string; children: ReactNode }) {
  const state = useState(initial);
  return <SelectedVariant value={state}>{children}</SelectedVariant>;
}

export function useSelectedVariant(): State {
  const state = use(SelectedVariant);
  if (!state) throw new Error("useSelectedVariant va dentro de SelectedVariantProvider");
  return state;
}
