import type { Category } from "@tienda-celu/contracts";
import { categoryMeta } from "@/lib/categories";
import { cn } from "@/lib/utils";

/**
 * Foto del producto. Mientras el catálogo use imágenes de relleno (placehold.co),
 * se muestra el ícono de la categoría; con fotos reales (Cloudinary) se usará next/image.
 */
export function ProductThumb({ category, className, iconClassName }: { category: Category; className?: string; iconClassName?: string }) {
  const Icon = categoryMeta[category].icon;
  return (
    <div className={cn("grid aspect-square place-items-center bg-gradient-to-b from-muted to-secondary", className)}>
      <Icon className={cn("size-14 text-muted-foreground/60", iconClassName)} strokeWidth={1.25} aria-hidden />
    </div>
  );
}
