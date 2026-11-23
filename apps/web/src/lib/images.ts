/**
 * Fotos de producto. Hoy son links que se pegan en el panel (cualquier sitio https); el catálogo
 * de ejemplo usa imágenes de relleno, que no se muestran: en su lugar va el ícono de la categoría.
 */
const PLACEHOLDER_HOSTS = new Set(["placehold.co", "via.placeholder.com", "placehold.it", "dummyimage.com"]);

/** ¿Es una foto que vale la pena mostrar? (https y no de relleno) */
export function isRealPhoto(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !PLACEHOLDER_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Ancho que ocupa la foto en pantalla (atributo `sizes`): con esto el celular baja la versión más
 * liviana que se ve nítida. Contenedor de la tienda: max-w-6xl (1152 px).
 */
export const photoSizes = {
  /** Tarjetas: 2 columnas en el celular, 3 en tablet, 4 en computador. */
  card: "(min-width: 1152px) 270px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw",
  /** Foto grande de la ficha: todo el ancho en el celular, media pantalla en computador. */
  product: "(min-width: 1152px) 540px, (min-width: 768px) 50vw, 100vw",
} as const;
