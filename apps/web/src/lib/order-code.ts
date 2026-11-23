/**
 * Forma del código de pedido: "TC-" + 6 letras o números. Es la misma regla de `OrderCode` en el
 * contrato, escrita aquí sin zod porque el formulario de rastreo corre en el navegador.
 */
const ORDER_CODE = /^TC-[A-Z0-9]{6}$/;

/**
 * Normaliza lo que escribe el cliente: "tc uz6xjr", "UZ6XJR", "tc-uz6xjr" → "TC-UZ6XJR".
 * Devuelve null si no tiene forma de código.
 */
export function normalizeOrderCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("TC") && raw.length === 8 ? raw.slice(2) : raw;
  const code = `TC-${body}`;
  return ORDER_CODE.test(code) ? code : null;
}
