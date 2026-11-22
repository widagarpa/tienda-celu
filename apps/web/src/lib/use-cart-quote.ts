"use client";

import { useEffect, useState, useTransition } from "react";
import type { CartItem, CartQuote } from "@tienda-celu/contracts";
import { quoteCartAction } from "@/app/carrito/actions";
import { useCartItems } from "@/lib/cart";

/** Ítems del carrito + su cotización del servidor, recalculada cada vez que cambian. */
export function useCartQuote(): {
  items: CartItem[];
  quote: CartQuote | null;
  error: boolean;
  pending: boolean;
} {
  const items = useCartItems();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    startTransition(async () => {
      try {
        const q = await quoteCartAction({ items });
        if (!cancelled) {
          setQuote(q);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [items]);

  return { items, quote, error, pending };
}
