"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * "Mi celu": el modelo de celular del cliente, recordado en el navegador.
 * Lo usan la home, el catálogo y la página Mi celu (WEB-05).
 * Si el navegador bloquea localStorage (modo privado), se guarda solo en memoria.
 */
const KEY = "tc:modelo";
const listeners = new Set<() => void>();
let memory: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(id: string | null) {
  memory = id;
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento: queda en memoria */
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // otras pestañas
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** [idDelModelo | null, cambiar]. En el servidor siempre es null. */
export function useMyPhoneModel(validIds?: readonly string[]): [string | null, (id: string | null) => void] {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const value = stored && (!validIds || validIds.includes(stored)) ? stored : null;
  const set = useCallback((id: string | null) => write(id), []);
  return [value, set];
}
