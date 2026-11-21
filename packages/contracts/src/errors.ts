import { z } from "zod";

export const ErrorCode = z.enum([
  "VALIDATION_ERROR", // 400
  "UNAUTHORIZED", // 401
  "FORBIDDEN", // 403
  "NOT_FOUND", // 404
  "OUT_OF_STOCK", // 409
  "CONFLICT", // 409
  "RATE_LIMITED", // 429
  "INTERNAL_ERROR", // 500
]);

/** Forma única de todos los errores de la API. */
export const ApiError = z.object({
  error: z.object({
    code: ErrorCode,
    /** Mensaje en español, apto para mostrar al cliente. */
    message: z.string(),
    /** Detalle opcional (p. ej. campos inválidos o variantes sin stock). */
    details: z.unknown().optional(),
  }),
});

export type ErrorCode = z.output<typeof ErrorCode>;
export type ApiError = z.output<typeof ApiError>;
