import { z } from "zod";

/** Identificador opaco (cuid, uuid o slug). El back decide el formato; el front no lo interpreta. */
export const Id = z.string().min(1).max(64);

/** Slug para URLs: minúsculas, números y guiones. */
export const Slug = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug inválido");

/** Dinero en pesos colombianos, entero (sin centavos). */
export const Cop = z.number().int().nonnegative();

/** Fecha ISO-8601 serializada como string. */
export const IsoDate = z.iso.datetime({ offset: true });

/**
 * Celular colombiano. Acepta espacios, guiones y prefijo +57 / 57;
 * se normaliza a 10 dígitos que empiezan por 3 (ej. "3001234567").
 */
export const ColombianMobile = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/[\s\-().]/g, "").replace(/^\+?57(?=3\d{9}$)/, "") : v),
  z.string().regex(/^3\d{9}$/, "Número de WhatsApp inválido (debe ser un celular colombiano)"),
);

export const Pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});

export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().nonnegative(),
  });
