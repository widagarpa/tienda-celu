import { OrderCode } from "@tienda-celu/contracts";

/**
 * Normaliza lo que escribe el cliente: "tc uz6xjr", "UZ6XJR", "tc-uz6xjr" → "TC-UZ6XJR".
 * Devuelve null si no tiene forma de código.
 */
export function normalizeOrderCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("TC") && raw.length === 8 ? raw.slice(2) : raw;
  const code = `TC-${body}`;
  return OrderCode.safeParse(code).success ? code : null;
}
