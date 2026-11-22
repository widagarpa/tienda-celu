"use client";

import { useEffect, useState, useTransition } from "react";
import type { CartItem, CartQuote, FulfillmentMethod } from "@tienda-celu/contracts";
import { quoteCartAction } from "@/app/carrito/actions";
import { useCartItems } from "@/lib/cart";

/**
 * Ítems del carrito + su cotización del servidor, recalculada cada vez que cambian
 * los ítems, la forma de entrega (recoger en tienda = envío $0) o el código de retoma.
 */
export function useCartQuote(opts: { fulfillmentMethod?: FulfillmentMethod; tradeInCode?: string } = {}): {
  items: CartItem[];
  quote: CartQuote | null;
  error: boolean;
  pending: boolean;
} {
  const items = useCartItems();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const { fulfillmentMethod, tradeInCode } = opts;

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    startTransition(async () => {
      try {
        const q = await quoteCartAction({ items, fulfillmentMethod, tradeInCode: tradeInCode || undefined });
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
  }, [items, fulfillmentMethod, tradeInCode]);

  return { items, quote, error, pending };
}
