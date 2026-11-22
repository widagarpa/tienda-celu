/**
 * (0.8.0) IP real del cliente detrás de la web (INFRA-03).
 *
 * En producción el navegador habla con la web (Next) y la web con la API: la API solo ve la IP del
 * servidor de la web, así que el rate limit (checkout, login…) quedaría compartido por toda la tienda.
 * La web reenvía la IP del cliente FIRMADA con un secreto que solo conocen la web y la API
 * (CLIENT_IP_SECRET). La API la usa solo si la firma es válida y reciente; si no, usa la IP de la
 * conexión. Así nadie puede falsificar su IP mandando el encabezado a mano.
 *
 *   x-client-ip      IP del cliente (IPv4 o IPv6)
 *   x-client-ip-ts   segundos UNIX en que la web firmó
 *   x-client-ip-sig  HMAC-SHA256("<ip>.<ts>", CLIENT_IP_SECRET) en hexadecimal
 *
 * Uso en el servidor de la web (nunca en el navegador: el secreto no puede llegar al cliente):
 *   const headers = await clientIpHeaders(ipDelCliente, process.env.CLIENT_IP_SECRET!);
 *   fetch(urlDeLaApi, { headers: { ...headers, ... } });
 */

export const CLIENT_IP_HEADER = "x-client-ip";
export const CLIENT_IP_TS_HEADER = "x-client-ip-ts";
export const CLIENT_IP_SIG_HEADER = "x-client-ip-sig";
/** Una firma vale 60 s (tolera relojes un poco desfasados en ambos sentidos). */
export const CLIENT_IP_MAX_AGE_SECONDS = 60;

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Firma HMAC-SHA256 de "<ip>.<ts>". Usa Web Crypto: funciona igual en Node (API y Next). */
export async function signClientIp(ip: string, timestamp: number, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(`${ip}.${timestamp}`)));
}

/** Los tres encabezados listos para agregar a la petición de la web a la API. */
export async function clientIpHeaders(ip: string, secret: string, now = Date.now()): Promise<Record<string, string>> {
  const ts = Math.floor(now / 1000);
  return {
    [CLIENT_IP_HEADER]: ip,
    [CLIENT_IP_TS_HEADER]: String(ts),
    [CLIENT_IP_SIG_HEADER]: await signClientIp(ip, ts, secret),
  };
}
