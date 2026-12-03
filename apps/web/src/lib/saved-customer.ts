"use client";

import { useSyncExternalStore } from "react";
import type { ShippingZoneId } from "@tienda-celu/contracts";

/**
 * Datos del cliente recordados en SU navegador para no volver a escribirlos
 * en la próxima compra. No se envían a ningún lado hasta que haga un pedido.
 */
export type SavedCustomer = {
  name: string;
  whatsapp: string;
  email?: string;
  department: string;
  city: string;
  neighborhood?: string;
  address: string;
  zone?: ShippingZoneId;
};

const KEY = "tc:cliente";
const listeners = new Set<() => void>();
let lastRaw: string | null | undefined;
let lastValue: SavedCustomer | null = null;

function snapshot(): SavedCustomer | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* sin almacenamiento */
  }
  if (raw === lastRaw) return lastValue;
  lastRaw = raw;
  try {
    lastValue = raw ? (JSON.parse(raw) as SavedCustomer) : null;
  } catch {
    lastValue = null;
  }
  return lastValue;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useSavedCustomer(): SavedCustomer | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

export function saveCustomer(c: SavedCustomer) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* sin almacenamiento */
  }
  listeners.forEach((l) => l());
}

export function forgetCustomer() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento */
  }
  listeners.forEach((l) => l());
}
