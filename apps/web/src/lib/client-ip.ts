import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { connection } from "next/server";
import { clientIpHeaders } from "@tienda-celu/contracts";

/**
 * IP real del cliente firmada para la API (contrato 0.8.0, INFRA-03).
 *
 * La web llama a la API desde su propio servidor: sin esto la API vería la misma IP para todos y el
 * límite de peticiones (p. ej. 10 pedidos por minuto) sería para toda la tienda.
 *
 * - IP: `X-Real-IP`, que pone el edge de Railway (el cliente no la puede falsificar). Si no está,
 *   el ÚLTIMO valor de `X-Forwarded-For` (lo agrega el proxy más cercano; los primeros los puede
 *   inventar el cliente).
 * - Sin CLIENT_IP_SECRET (desarrollo con mocks) no se envía nada y la API usa la IP de la conexión.
 *
 * Solo para llamadas SIN caché (acciones y páginas por petición): dentro de "use cache" no hay
 * petición del cliente y la respuesta se comparte entre todos.
 */
export async function forwardedClientIp(): Promise<Record<string, string>> {
  const secret = process.env.CLIENT_IP_SECRET;
  if (!secret) return {};
  // La firma lleva la hora (Date.now): solo con la petición real, nunca al prerenderizar ni en el
  // prefetch parcial del panel (Next lo marca como "valor inestable").
  await connection();
  const h = await headers();
  const ip = h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (!ip || !isIP(ip)) return {};
  return clientIpHeaders(ip, secret);
}
