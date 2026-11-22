"use server";

import { CartQuoteRequest, type CartQuote } from "@tienda-celu/contracts";
import { quoteCart } from "@/lib/api";

/**
 * Precios y stock actuales de lo que hay en el carrito del navegador.
 * Se valida la entrada con el contrato: nunca se confía en datos del navegador.
 */
export async function quoteCartAction(input: unknown): Promise<CartQuote> {
  const req = CartQuoteRequest.parse(input);
  return quoteCart(req);
}
