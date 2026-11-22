"use client";

import { useSyncExternalStore } from "react";
import type { CartItem } from "@tienda-celu/contracts";

/**
 * Carrito del navegador (WEB-08). Solo guarda { variantId, quantity }:
 * precios y stock se piden al servidor con quoteCart, nunca se confía en el navegador.
 */
const KEY = "tc:carrito";
const MAX_QTY = 20;
const listeners = new Set<() => void>();
const EMPTY: CartItem[] = [];

let memory: string | null = null;
let lastRaw: string | null | undefined;
let lastItems: CartItem[] = EMPTY;

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

/** Devuelve siempre la misma referencia mientras no cambie el contenido (requisito de useSyncExternalStore). */
function snapshot(): CartItem[] {
  const raw = readRaw();
  if (raw === lastRaw) return lastItems;
  lastRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    lastItems = Array.isArray(parsed)
      ? parsed.filter(
          (i): i is CartItem =>
            typeof i?.variantId === "string" && Number.isInteger(i?.quantity) && i.quantity > 0,
        )
      : EMPTY;
  } catch {
    lastItems = EMPTY;
  }
  return lastItems;
}

function save(items: CartItem[]) {
  const raw = JSON.stringify(items);
  memory = raw;
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    /* modo privado: queda en memoria */
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const cart = {
  add(variantId: string, quantity = 1) {
    const items = snapshot();
    const found = items.find((i) => i.variantId === variantId);
    save(
      found
        ? items.map((i) =>
            i.variantId === variantId ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + quantity) } : i,
          )
        : [...items, { variantId, quantity: Math.min(MAX_QTY, quantity) }],
    );
  },
  setQuantity(variantId: string, quantity: number) {
    if (quantity <= 0) return cart.remove(variantId);
    save(snapshot().map((i) => (i.variantId === variantId ? { ...i, quantity: Math.min(MAX_QTY, quantity) } : i)));
  },
  remove(variantId: string) {
    save(snapshot().filter((i) => i.variantId !== variantId));
  },
  clear() {
    save([]);
  },
};

/** Ítems del carrito. En el servidor (y antes de hidratar) es una lista vacía. */
export function useCartItems(): CartItem[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

export function useCartCount(): number {
  return useCartItems().reduce((n, i) => n + i.quantity, 0);
}
