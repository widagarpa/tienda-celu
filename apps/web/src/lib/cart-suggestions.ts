"use client";

import { useEffect, useState } from "react";
import type { CardProduct } from "@/lib/product-helpers";

export type CartSuggestions = { title: string; items: CardProduct[] };

/**
 * Qué más ofrecer según las variantes del carrito (GET /api/sugerencias). Mientras llega la nueva
 * respuesta se queda con la anterior, para que la lista no parpadee al agregar algo.
 */
export function useCartSuggestions(variantIds: string[], limit: number): CartSuggestions | null {
  const key = [...variantIds].sort().join(",");
  const [data, setData] = useState<CartSuggestions | null>(null);
  useEffect(() => {
    if (!key) return;
    const params = new URLSearchParams();
    for (const id of key.split(",")) params.append("variante", id);
    params.set("limite", String(limit));
    const ctrl = new AbortController();
    fetch(`/api/sugerencias?${params}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? (res.json() as Promise<CartSuggestions>) : null))
      .then((body) => body && setData(body))
      .catch(() => {}); // sin sugerencias no pasa nada: el carrito sigue igual
    return () => ctrl.abort();
  }, [key, limit]);
  return key ? data : null;
}
