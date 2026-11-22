/**
 * IP real del cliente (contrato 0.8.0, INFRA-03). La web la reenvía firmada con CLIENT_IP_SECRET
 * (`signClientIp` de `@tienda-celu/contracts/client-ip`); aquí se acepta solo si la firma es válida
 * y reciente (`verifyClientIp`). Si no, se usa la IP de la conexión, como siempre.
 */
import { verifyClientIp } from "@tienda-celu/contracts/client-ip";
import type { FastifyRequest } from "fastify";

const cache = new WeakMap<FastifyRequest, string>();

/** IP a usar para el rate limit, los registros y la sesión del panel. */
export function clientIpOf(req: FastifyRequest, secret: string): string {
  const hit = cache.get(req);
  if (hit) return hit;
  const ip = verifyClientIp(req.headers, secret) ?? req.ip;
  cache.set(req, ip);
  return ip;
}
