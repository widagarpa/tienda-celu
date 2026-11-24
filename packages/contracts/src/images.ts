/**
 * (0.12.0) Fotos rápidas: links de Cloudinary del tamaño y formato justos, servidos desde su CDN
 * (con servidores cerca de Colombia) en vez de optimizarlas en el servidor de la web.
 * Sin zod: se puede usar en el navegador (por ejemplo como `loader` de next/image) sin cargar el
 * contrato entero. https://cloudinary.com/documentation/image_transformations
 */

/**
 * Lado más largo con que se GUARDA una foto subida desde el panel: la API la achica al subirla
 * (transformación "incoming" c_limit). Alcanza para la ficha en pantallas de alta densidad.
 */
export const PRODUCT_IMAGE_MAX_PX = 1600;

/** Prefijo de una foto guardada en Cloudinary: https://res.cloudinary.com/<cuenta>/image/upload/ */
const CLOUDINARY_UPLOAD = /^https:\/\/res\.cloudinary\.com\/[^/?#]+\/image\/upload\//;

/** ¿Es una foto de Cloudinary (que se puede pedir de otro tamaño cambiando el link)? */
export function isCloudinaryUrl(url: string): boolean {
  return CLOUDINARY_UPLOAD.test(url);
}

export type ImageSize = {
  /** Ancho en píxeles reales (ya multiplicado por la densidad de la pantalla). */
  width: number;
  /** 1–100. Sin valor, Cloudinary elige la calidad más liviana que se ve bien (q_auto). */
  quality?: number;
};

/**
 * La misma foto con el ancho pedido, en el formato más liviano que acepte el navegador (AVIF o
 * WebP: f_auto), con calidad automática (q_auto) y sin agrandarla nunca (c_limit). Un link que no
 * es de Cloudinary se devuelve igual (para esos, la web puede seguir usando el optimizador de Next).
 *   https://res.cloudinary.com/x/image/upload/v1/productos/a.jpg con { width: 540 }
 *   → https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_540/v1/productos/a.jpg
 * Pensado para los links tal como los guarda la API (sin transformaciones en el link).
 */
export function cloudinaryImageUrl(url: string, { width, quality }: ImageSize): string {
  const prefix = url.match(CLOUDINARY_UPLOAD)?.[0];
  if (!prefix) return url;
  const w = Math.max(1, Math.round(width));
  const q = quality ? `q_${Math.min(100, Math.max(1, Math.round(quality)))}` : "q_auto";
  return `${prefix}f_auto,${q},c_limit,w_${w}/${url.slice(prefix.length)}`;
}

/**
 * Con la forma de un `loader` de next/image: `getImageProps({ src, loader: cloudinaryLoader, … })`.
 * Next arma el srcset con los anchos de `deviceSizes`; cada uno sale directo del CDN de Cloudinary.
 */
export function cloudinaryLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  return cloudinaryImageUrl(src, { width, quality });
}
