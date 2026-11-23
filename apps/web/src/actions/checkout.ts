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
  } catch (e) {
    // Si la API tardó demasiado, el pedido pudo crearse igual: mejor confirmar por WhatsApp que repetirlo.
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: timedOut
          ? "La tienda tardó en responder y puede que el pedido sí se haya creado. Escríbenos por WhatsApp antes de intentarlo de nuevo."
          : "No pudimos crear el pedido. Inténtalo de nuevo o escríbenos por WhatsApp.",
      },
    };
  }
}
