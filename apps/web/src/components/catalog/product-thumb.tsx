import { getImageProps } from "next/image";
import type { Category } from "@tienda-celu/contracts";
import { cloudinaryLoader, isCloudinaryUrl } from "@tienda-celu/contracts/images";
import { categoryMeta } from "@/lib/categories";
import { isRealPhoto, photoSizes } from "@/lib/images";
import { cn } from "@/lib/utils";

/**
 * Foto del producto. La optimiza Next (WebP del ancho justo para cada pantalla), pero se entrega
 * como <img> normal: sin el componente <Image>, que suma JavaScript y trabajo al cargar cada tarjeta.
 *
 * - Sin foto real (el catálogo de ejemplo usa imágenes de relleno de placehold.co): ícono de la categoría.
 * - Link roto (la borraron del sitio de donde se copió): el script de app/layout.tsx marca la foto
 *   con data-failed, la foto se oculta y aparece el ícono.
 */
export function ProductThumb({
  category,
  src,
  alt = "",
  sizes = photoSizes.card,
  preload,
  className,
  iconClassName,
}: {
  category: Category;
  src?: string | null;
  alt?: string;
  /** Ancho en pantalla (ver photoSizes). Por defecto, el de una tarjeta. */
  sizes?: string;
  /** Solo la foto principal de la página (la primera que se ve): se pide antes que lo demás. */
  preload?: boolean;
  className?: string;
  iconClassName?: string;
}) {
  const Icon = categoryMeta[category].icon;
  // Con getImageProps, `preload` solo quita la carga diferida: la prioridad alta se pide aparte.
  // Fotos de Cloudinary (0.12.0): cada ancho del srcset sale directo de su CDN. Un link pegado de otro
  // sitio se muestra tal cual (sin pasar por el optimizador de Next, que solo acepta Cloudinary).
  const cloudinary = isRealPhoto(src) && isCloudinaryUrl(src);
  const photo = isRealPhoto(src)
    ? getImageProps({
        src,
        alt,
        fill: true,
        sizes,
        preload,
        fetchPriority: preload ? "high" : undefined,
        loader: cloudinary ? cloudinaryLoader : undefined,
        unoptimized: !cloudinary,
      }).props
    : null;
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-white", className)}>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada por getImageProps
        <img
          {...photo}
          alt={alt}
          data-photo=""
          className="peer object-contain data-[failed]:hidden"
          // El script de fotos rotas puede agregar data-failed antes de que React tome la página.
          suppressHydrationWarning
        />
      )}
      <div
        className={cn(
          "absolute inset-0 place-items-center bg-gradient-to-b from-muted to-secondary",
          photo ? "hidden peer-data-[failed]:grid" : "grid",
        )}
      >
        <Icon className={cn("size-14 text-muted-foreground/60", iconClassName)} strokeWidth={1.25} aria-hidden />
      </div>
    </div>
  );
}
