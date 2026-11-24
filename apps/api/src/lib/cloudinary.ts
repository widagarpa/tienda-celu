/**
 * Fotos de producto en Cloudinary (contrato 0.11.0, API-08). Subida firmada desde la API: el secreto
 * nunca llega al navegador. Sin SDK: un POST multipart a la API de subida con firma SHA-1.
 * https://cloudinary.com/documentation/upload_images#generating_authentication_signatures
 */
import { createHash } from "node:crypto";
import type { ProductImageMime, UploadedImage } from "@tienda-celu/contracts";

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string; folder: string };

/** Sube una foto ya validada y devuelve su link público. Los tests usan uno falso (sin red). */
export type ImageUploader = (file: Buffer, contentType: ProductImageMime) => Promise<UploadedImage>;

/**
 * `CLOUDINARY_URL` = cloudinary://API_KEY:API_SECRET@CLOUD_NAME (Cloudinary → Settings → API Keys →
 * "API environment variable"). Vacía = sin fotos subidas (el panel sigue aceptando links).
 * Si viene mal escrita, la API no arranca: mejor un error claro al desplegar que fotos que fallan.
 */
export function parseCloudinaryUrl(raw: string | undefined, folder: string): CloudinaryConfig | null {
  const value = raw?.trim();
  if (!value) return null;
  let url: URL | null = null;
  try {
    url = new URL(value);
  } catch {
    url = null;
  }
  if (!url || url.protocol !== "cloudinary:" || !url.username || !url.password || !url.hostname) {
    // Sin repetir el valor: trae el secreto.
    throw new Error("CLOUDINARY_URL inválida: debe ser cloudinary://API_KEY:API_SECRET@CLOUD_NAME (Cloudinary → Settings → API Keys).");
  }
  return {
    cloudName: decodeURIComponent(url.hostname),
    apiKey: decodeURIComponent(url.username),
    apiSecret: decodeURIComponent(url.password),
    folder,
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

export function cloudinaryUploader(
  cfg: CloudinaryConfig,
  deps: { fetch?: typeof fetch; now?: () => number } = {},
): ImageUploader {
  const doFetch = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  return async (file, contentType) => {
    const timestamp = Math.floor(now() / 1000);
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(file)], { type: contentType }), `foto.${EXTENSION[contentType]}`);
    form.append("api_key", cfg.apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", cfg.folder);
    form.append("signature", cloudinarySignature({ folder: cfg.folder, timestamp }, cfg.apiSecret));

    const res = await doFetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json().catch(() => null)) as CloudinaryResponse | null;
    if (!res.ok || !body?.secure_url || !body.width || !body.height) {
      throw new Error(`Cloudinary respondió ${res.status}: ${body?.error?.message ?? "sin detalle"}`);
    }
    return { url: body.secure_url, width: body.width, height: body.height, bytes: body.bytes ?? file.length };
  };
}
