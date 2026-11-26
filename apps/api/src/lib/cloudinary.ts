/**
 * Fotos de producto en Cloudinary (contrato 0.11.0, API-08). Subida firmada desde la API: el secreto
 * nunca llega al navegador. Sin SDK: un POST multipart a la API de subida con firma SHA-1.
 * https://cloudinary.com/documentation/upload_images#generating_authentication_signatures
 */
import { createHash } from "node:crypto";
import { PRODUCT_IMAGE_MAX_PX, type ProductImageMime, type UploadedImage } from "@tienda-celu/contracts";

/** Achicar al guardar, sin agrandar nunca: c_limit al lado más largo (contrato 0.12.0). */
export const INCOMING_TRANSFORMATION = `c_limit,w_${PRODUCT_IMAGE_MAX_PX},h_${PRODUCT_IMAGE_MAX_PX}`;

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string; folder: string };

/** Fotos de producto: subir una foto ya validada y probar las llaves. Los tests usan uno falso (sin red). */
export type ImageStore = {
  upload(file: Buffer, contentType: ProductImageMime): Promise<UploadedImage>;
  /** Prueba las llaves sin subir nada (ping de la Admin API de Cloudinary). */
  check(): Promise<{ ok: true } | { ok: false; reason: string }>;
};

const BAD_FORMAT =
  "CLOUDINARY_URL está mal escrita: debe ser cloudinary://API_KEY:API_SECRET@CLOUD_NAME, sin comillas (Cloudinary → Settings → API Keys).";
const PLACEHOLDERS =
  "CLOUDINARY_URL tiene los textos de ejemplo de Cloudinary (<your_api_key>, <your_api_secret>): reemplázalos por tu API Key y tu API Secret.";

/**
 * `CLOUDINARY_URL` = cloudinary://API_KEY:API_SECRET@CLOUD_NAME (Cloudinary → Settings → API Keys →
 * "API environment variable"). Vacía = sin fotos subidas (el panel sigue aceptando links).
 * Acepta los errores típicos al pegarla: con "CLOUDINARY_URL=" adelante, entre comillas, o con las llaves
 * reales todavía entre los signos del ejemplo (<123…>:<abc…>). Si igual viene mal, NO tumba la API: las
 * fotos quedan apagadas y `problem` explica qué corregir, sin mostrar el secreto.
 */
export function readCloudinaryUrl(raw: string | undefined, folder: string): { config: CloudinaryConfig | null; problem: string | null } {
  let value = raw?.trim() ?? "";
  value = value.replace(/^CLOUDINARY_URL\s*=\s*/i, "").trim();
  if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1).trim();
  if (!value) return { config: null, problem: null };
  if (/your_api_(key|secret)/i.test(value)) return { config: null, problem: PLACEHOLDERS };
  // "<" y ">" nunca son parte de una llave de Cloudinary: son los signos del ejemplo que quedaron al pegar.
  value = value.replace(/[<>]/g, "");
  let url: URL | null = null;
  try {
    url = new URL(value);
  } catch {
    url = null;
  }
  if (!url || url.protocol !== "cloudinary:" || !url.username || !url.password || !url.hostname) {
    return { config: null, problem: BAD_FORMAT };
  }
  return {
    config: {
      cloudName: decodeURIComponent(url.hostname),
      apiKey: decodeURIComponent(url.username),
      apiSecret: decodeURIComponent(url.password),
      folder,
    },
    problem: null,
  };
}

/** Firma de Cloudinary: parámetros ordenados "clave=valor" unidos con "&", más el secreto, en SHA-1. */
export function cloudinarySignature(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

const EXTENSION: Record<ProductImageMime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

type CloudinaryResponse = { secure_url?: string; width?: number; height?: number; bytes?: number; error?: { message?: string } };

export function cloudinaryStore(cfg: CloudinaryConfig, deps: { fetch?: typeof fetch; now?: () => number } = {}): ImageStore {
  const doFetch = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  const base = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}`;

  const check: ImageStore["check"] = async () => {
    try {
      const auth = Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString("base64");
      const res = await doFetch(`${base}/ping`, { headers: { authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(10_000) });
      const body = (await res.json().catch(() => null)) as { status?: string } | null;
      if (res.ok && body?.status === "ok") return { ok: true };
      if (res.status === 401 || res.status === 403) {
        return { ok: false, reason: "Cloudinary rechazó las llaves: revisa la API Key y el API Secret de CLOUDINARY_URL." };
      }
      if (res.status === 404) return { ok: false, reason: "Cloudinary no encontró esa cuenta: revisa el cloud name (lo que va después de @)." };
      return { ok: false, reason: `Cloudinary respondió ${res.status}. Inténtalo de nuevo en un momento.` };
    } catch {
      return { ok: false, reason: "No pudimos comunicarnos con Cloudinary. Inténtalo de nuevo en un momento." };
    }
  };

  const upload: ImageStore["upload"] = async (file, contentType) => {
    const timestamp = Math.floor(now() / 1000);
    // Se guarda ya achicada (transformación "incoming", firmada): una foto de celular de 4000 px y
    // varios MB queda en máximo 1600 px por lado. La web pide después cada tamaño con cloudinaryImageUrl.
    const signed = { folder: cfg.folder, timestamp, transformation: INCOMING_TRANSFORMATION };
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(file)], { type: contentType }), `foto.${EXTENSION[contentType]}`);
    form.append("api_key", cfg.apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", cfg.folder);
    form.append("transformation", INCOMING_TRANSFORMATION);
    form.append("signature", cloudinarySignature(signed, cfg.apiSecret));

    const res = await doFetch(`${base}/image/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) });
    const body = (await res.json().catch(() => null)) as CloudinaryResponse | null;
    if (!res.ok || !body?.secure_url || !body.width || !body.height) {
      throw new Error(`Cloudinary respondió ${res.status}: ${body?.error?.message ?? "sin detalle"}`);
    }
    return { url: body.secure_url, width: body.width, height: body.height, bytes: body.bytes ?? file.length };
  };

  return { upload, check };
}
