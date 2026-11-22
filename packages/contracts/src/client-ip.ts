/**
 * (0.8.0) IP real del cliente firmada por la web (solo servidor: usa node:crypto).
 *
 * La web llama a la API desde su propio servidor, así que la API vería la misma IP para todos
 * los clientes y el límite de peticiones (p. ej. 10 pedidos por minuto) sería para toda la tienda.
 * La web reenvía la IP del cliente (en Railway: encabezado `X-Real-IP` del edge) firmada con un
 * secreto compartido (`CLIENT_IP_SECRET`); la API solo la usa si la firma es válida y reciente.
 *
 *   x-client-ip      IP del cliente (IPv4 o IPv6)
 *   x-client-ip-ts   segundos Unix en que la web firmó
 *   x-client-ip-sig  HMAC-SHA256 en hex de "v1.<ip>.<ts>" con CLIENT_IP_SECRET
 *
 * Import: `@tienda-celu/contracts/client-ip` (no está en el índice para que no llegue al navegador).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

export const CLIENT_IP_HEADER = "x-client-ip";
export const CLIENT_IP_TS_HEADER = "x-client-ip-ts";
export const CLIENT_IP_SIG_HEADER = "x-client-ip-sig";
/** Una firma vale 60 s (tolera ±60 s de diferencia de reloj). */
export const CLIENT_IP_MAX_AGE_SECONDS = 60;
/** Secreto mínimo razonable (32 caracteres, p. ej. `openssl rand -hex 32` da 64). */
export const CLIENT_IP_MIN_SECRET_LENGTH = 32;

function sign(ip: string, ts: number, secret: string): string {
  return createHmac("sha256", secret).update(`v1.${ip}.${ts}`).digest("hex");
}

/** Encabezados que la web agrega a cada llamada a la API. Vacío si falta la IP o el secreto. */
export function signClientIp(ip: string | null | undefined, secret: string | null | undefined, nowMs = Date.now()): Record<string, string> {
  const clean = ip?.trim();
  if (!clean || !isIP(clean) || !secret || secret.length < CLIENT_IP_MIN_SECRET_LENGTH) return {};
  const ts = Math.floor(nowMs / 1000);
  return {
    [CLIENT_IP_HEADER]: clean,
    [CLIENT_IP_TS_HEADER]: String(ts),
    [CLIENT_IP_SIG_HEADER]: sign(clean, ts, secret),
  };
}

type HeaderBag = Record<string, string | string[] | undefined> | { get(name: string): string | null };

function read(h: HeaderBag, name: string): string | undefined {
  if (typeof (h as { get?: unknown }).get === "function") return (h as { get(n: string): string | null }).get(name) ?? undefined;
  const v = (h as Record<string, string | string[] | undefined>)[name];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * Para la API: devuelve la IP del cliente si la firma es válida y reciente; si no, null (y la API
 * usa la IP de la conexión, como siempre). Compara en tiempo constante.
 */
export function verifyClientIp(headers: HeaderBag, secret: string | null | undefined, nowMs = Date.now()): string | null {
  if (!secret || secret.length < CLIENT_IP_MIN_SECRET_LENGTH) return null;
  const ip = read(headers, CLIENT_IP_HEADER)?.trim();
  const tsRaw = read(headers, CLIENT_IP_TS_HEADER)?.trim();
  const sig = read(headers, CLIENT_IP_SIG_HEADER)?.trim().toLowerCase();
  if (!ip || !tsRaw || !sig || !isIP(ip) || !/^\d{1,12}$/.test(tsRaw) || !/^[0-9a-f]{64}$/.test(sig)) return null;
  const ts = Number(tsRaw);
  if (Math.abs(nowMs / 1000 - ts) > CLIENT_IP_MAX_AGE_SECONDS) return null;
  const expected = Buffer.from(sign(ip, ts, secret), "hex");
  const given = Buffer.from(sig, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected) ? ip : null;
}
