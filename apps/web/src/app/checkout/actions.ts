"use server";

import { CheckoutRequest } from "@tienda-celu/contracts";
import { checkout } from "@/lib/api";
import type { CheckoutResult } from "@/lib/api/types";

/** Crea el pedido. Valida otra vez en el servidor: el navegador nunca es fuente de verdad. */
export async function createOrderAction(input: unknown): Promise<CheckoutResult> {
  const parsed = CheckoutRequest.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Revisa los datos marcados.",
        details: parsed.error.issues.map((i) => i.path.join(".")),
      },
    };
  }
  try {
    return await checkout(parsed.data);
  } catch {
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "No pudimos crear el pedido. Inténtalo de nuevo o escríbenos por WhatsApp." },
    };
  }
}
