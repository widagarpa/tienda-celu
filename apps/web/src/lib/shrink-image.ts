/**
 * Las fotos del celular pesan varios MB: se achican en el navegador (JPEG del lado más largo pedido)
 * antes de subirlas. Así suben rápido con datos móviles. Si no se puede (formato raro, navegador
 * viejo) o no ahorra nada, se devuelve el archivo tal cual.
 */
export async function shrinkImage(file: File, { maxPx = 1600, minBytes = 700_000, quality = 0.85 } = {}): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < minBytes) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // JPEG no tiene transparencia: sin este fondo, lo transparente de un PNG saldría negro.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
