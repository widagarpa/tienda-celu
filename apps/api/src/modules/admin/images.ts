/** Fotos de producto (contrato 0.11.0, API-08): se validan aquí y se suben a Cloudinary. */
import { PRODUCT_IMAGE_MAX_BYTES, ProductImageMime, type UploadedImage } from "@tienda-celu/contracts";
import { AppError, badRequest, conflict } from "../../errors.ts";
import type { ImageStore } from "../../lib/cloudinary.ts";
import { detectFileType } from "../../lib/storage.ts";

export const PHOTO_TOO_LARGE = "La foto pesa más de 10 MB. Envía una más liviana (el celular puede reducirla).";

/**
 * 409: la API no tiene CLOUDINARY_URL, o la tiene mal escrita (`problem` dice qué corregir, sin el
 * secreto). El panel puede seguir guardando fotos por link.
 */
export function photosNotConfigured(problem: string | null): AppError {
  return conflict(
    problem
      ? `Las fotos están apagadas: ${problem} Mientras tanto, pega el link de la foto.`
      : "Las fotos todavía no están configuradas en la tienda (falta la cuenta de Cloudinary). Mientras tanto, pega el link de la foto.",
    { reason: "fotos_sin_configurar" },
  );
}

/**
 * Valida la foto por su contenido (no por el nombre ni el tipo que dice el navegador) y la sube.
 * Si Cloudinary falla, el detalle va al log (`onError`) y el panel recibe un mensaje claro.
 */
export async function uploadProductImage(
  store: ImageStore,
  file: Buffer | undefined,
  onError: (err: unknown) => void,
): Promise<UploadedImage> {
  if (!file || file.length === 0) throw badRequest("Adjunta la foto.", { field: "file" });
  if (file.length > PRODUCT_IMAGE_MAX_BYTES) throw badRequest(PHOTO_TOO_LARGE, { field: "file" });
  const type = ProductImageMime.safeParse(detectFileType(file));
  if (!type.success) throw badRequest("Solo recibimos fotos JPG, PNG o WEBP.", { field: "file" });
  try {
    return await store.upload(file, type.data);
  } catch (err) {
    onError(err);
    throw new AppError("INTERNAL_ERROR", "No pudimos subir la foto. Inténtalo de nuevo en un momento; si sigue, pega el link de la foto.");
  }
}
