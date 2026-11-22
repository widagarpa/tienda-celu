/**
 * IP real del cliente (contrato 0.8.0, INFRA-03). La web la reenvía firmada con CLIENT_IP_SECRET;
 * aquí se acepta solo si la firma es válida y reciente. Si no, se usa la IP de la conexión.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_MAX_AGE_SECONDS,
  CLIENT_IP_SIG_HEADER,
  CLIENT_IP_TS_HEADER,
} from "@tienda-celu/contracts";
import type { FastifyRequest } from "fastify";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** IP firmada por la web, o null si falta, es vieja, no es una IP o la firma no coincide. */
export function verifiedClientIp(
  headers: Record<string, string | string[] | undefined>,
  secret: string,
  now = Date.now(),
): string | null {
  if (!secret) return null;
  const ip = one(headers[CLIENT_IP_HEADER])?.trim();
  const ts = one(headers[CLIENT_IP_TS_HEADER])?.trim();
  const sig = one(headers[CLIENT_IP_SIG_HEADER])?.trim().toLowerCase();
  if (!ip || !ts || !sig || !/^\d{1,12}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig) || isIP(ip) === 0) return null;
  if (Math.abs(Math.floor(now / 1000) - Number(ts)) > CLIENT_IP_MAX_AGE_SECONDS) return null;
  const expected = createHmac("sha256", secret).update(`${ip}.${ts}`).digest();
  const given = Buffer.from(sig, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected) ? ip : null;
}

const cache = new WeakMap<FastifyRequest, string>();

/** IP a usar para el rate limit y los registros: la firmada por la web o la de la conexión. */
export function clientIpOf(req: FastifyRequest, secret: string): string {
  const hit = cache.get(req);
  if (hit) return hit;
  const ip = verifiedClientIp(req.headers, secret) ?? req.ip;
  cache.set(req, ip);
  return ip;
}
