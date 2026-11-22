/**
 * Almacenamiento PRIVADO de archivos subidos (comprobantes de pago). En desarrollo es una carpeta
 * del servidor (UPLOADS_DIR, por defecto apps/api/storage, fuera del repo). En producción conviene
 * un almacenamiento privado (S3 / Cloudinary privado, API-08): este módulo es el único punto a cambiar.
 * Nada de aquí se sirve en una URL pública.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

/** Ruta absoluta dentro de la carpeta base; rechaza claves que intenten salirse ("../"). */
function safePath(baseDir: string, key: string): string {
  const base = resolve(baseDir);
  const full = resolve(base, key);
  if (!full.startsWith(base + sep)) throw new Error(`Clave de archivo inválida: ${key}`);
  return full;
}

export async function saveFile(baseDir: string, key: string, data: Buffer): Promise<void> {
  const full = safePath(baseDir, key);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, data, { mode: 0o600 });
}

export async function loadFile(baseDir: string, key: string): Promise<Buffer | null> {
  try {
    return await readFile(safePath(baseDir, key));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function deleteFile(baseDir: string, key: string): Promise<void> {
  await rm(safePath(baseDir, key), { force: true });
}

/**
 * Tipo real del archivo por sus primeros bytes ("magic numbers"), sin confiar en el nombre ni en
 * el Content-Type que manda el navegador.
 */
export function detectFileType(b: Buffer): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.length >= 5 && b.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

export const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
