import type { ApiError, CheckoutResponse } from "@tienda-celu/contracts";

/**
 * Resultado de crear un pedido. No se lanza excepción en errores esperados (sin stock,
 * datos inválidos) porque Next oculta el mensaje de los errores de Server Actions en producción.
 */
export type CheckoutResult = { ok: true; data: CheckoutResponse } | { ok: false; error: ApiError["error"] };
