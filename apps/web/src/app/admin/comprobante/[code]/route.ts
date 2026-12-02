import { PaymentProofMime, adminEndpoints, buildPath } from "@tienda-celu/contracts";
import { ADMIN_AVAILABLE, adminRawCall } from "@/lib/admin/api";
import { normalizeOrderCode } from "@/lib/order-code";

/**
 * WEB-14: muestra el comprobante de un pedido en el panel. Pasa por aquí (con la cookie de sesión)
 * para que el archivo nunca tenga una URL pública: tiene datos personales y bancarios.
 */
export async function GET(req: Request, ctx: RouteContext<"/admin/comprobante/[code]">) {
  const code = normalizeOrderCode((await ctx.params).code);
  if (!ADMIN_AVAILABLE || !code) return new Response("No encontrado", { status: 404 });

  const res = await adminRawCall(buildPath(adminEndpoints.getPaymentProof.path, { code }));
  if (res.status === 401) return Response.redirect(new URL("/admin/login?vencida=1", req.url), 303);
  if (!res.ok || !res.body) return new Response("Este pedido no tiene comprobante.", { status: 404 });

  // Solo se muestran en el navegador los tipos esperados; cualquier otra cosa se descarga.
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
  const safe = PaymentProofMime.safeParse(type);
  const ext = safe.success ? (type === "application/pdf" ? "pdf" : type.split("/")[1]) : "bin";
  return new Response(res.body, {
    headers: {
      "content-type": safe.success ? type : "application/octet-stream",
      "content-disposition": `${safe.success ? "inline" : "attachment"}; filename="comprobante-${code}.${ext}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      // Las fotos se abren aisladas del panel (sin scripts ni cookies). Al PDF no se le pone: con sandbox,
      // Chrome no abre su visor de PDF, que de todas formas corre aparte de la página.
      ...(safe.success && type !== "application/pdf" ? { "content-security-policy": "sandbox" } : {}),
    },
  });
}
