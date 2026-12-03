"use client";

import { useEffect, useState, useTransition } from "react";
import type { CartItem, CartQuote, FulfillmentMethod, ShippingZoneId } from "@tienda-celu/contracts";
import { quoteCartAction } from "@/actions/cart";
import { useCartItems } from "@/lib/cart";

/**
 * Última cotización recibida (solo en memoria, mientras la pestaña esté abierta). Al volver al
 * carrito o al checkout con los mismos productos se muestra al instante y la nueva la reemplaza.
 */
let lastQuote: { key: string; quote: CartQuote } | null = null;

/**
 * Ítems del carrito + su cotización del servidor, recalculada cada vez que cambian
 * los ítems, la forma de entrega (recoger en tienda = envío $0) o el código de retoma.
 */
export function useCartQuote(opts: { fulfillmentMethod?: FulfillmentMethod; tradeInCode?: string; couponCode?: string; zone?: ShippingZoneId } = {}): {
  items: CartItem[];
  quote: CartQuote | null;
  error: boolean;
  pending: boolean;
} {
  const items = useCartItems();
  const { fulfillmentMethod, tradeInCode, couponCode, zone } = opts;
  const key = JSON.stringify([items, fulfillmentMethod ?? null, tradeInCode || null, couponCode || null, zone ?? null]);
  const [quote, setQuote] = useState<CartQuote | null>(() => (lastQuote?.key === key ? lastQuote.quote : null));
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    startTransition(async () => {
      try {
        const q = await quoteCartAction({ items, fulfillmentMethod, tradeInCode: tradeInCode || undefined, couponCode: couponCode || undefined, zone });
        lastQuote = { key: JSON.stringify([items, fulfillmentMethod ?? null, tradeInCode || null, couponCode || null, zone ?? null]), quote: q };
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
  }, [items, fulfillmentMethod, tradeInCode, couponCode, zone]);

  return { items, quote, error, pending };
}
