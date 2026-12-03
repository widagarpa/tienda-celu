import { API_URL } from "@/lib/api-url";
import { forwardedClientIp } from "@/lib/client-ip";

/**
 * POST /api/chat → POST /v1/chat de la API (IA-01). Pasa el stream SSE tal cual. El navegador nunca llama
 * a la API directo: aquí se firma la IP real del cliente para los límites del chat.
 */
export async function POST(req: Request) {
  const body = await req.text();
  if (body.length > 60_000) return Response.json({ error: "Mensaje demasiado largo" }, { status: 413 });
  try {
    const res = await fetch(`${API_URL}/v1/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(await forwardedClientIp()) },
      body,
      signal: req.signal,
    });
    return new Response(res.body, {
      status: res.status,
      headers: {
        "content-type": res.headers.get("content-type") ?? "application/json",
        "cache-control": "no-cache, no-transform",
        ...(res.headers.get("retry-after") ? { "retry-after": res.headers.get("retry-after")! } : {}),
      },
    });
  } catch {
    return Response.json({ error: "El asistente no responde" }, { status: 502 });
  }
}
