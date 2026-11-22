import type { ApiError, CheckoutResponse } from "@tienda-celu/contracts";

/**
 * Resultado de una operación que puede fallar de forma esperada (sin stock, datos inválidos,
 * retoma no aceptada…). No se lanza excepción porque Next oculta el mensaje de los errores de
 * Server Actions en producción, y el cliente debe ver el motivo en español.
 */
export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError["error"] };

export type CheckoutResult = Result<CheckoutResponse>;
