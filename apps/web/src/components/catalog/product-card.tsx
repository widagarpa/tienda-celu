import { Plus } from "lucide-react";
import type { ProductSummary } from "@tienda-cel/contracts";
import { Badge } from "@/components/ui/badge";
import { categoryMeta, qualityLabel } from "@/lib/categories";
import { discountPercent, formatCop } from "@/lib/format";

export type CardProduct = ProductSummary & {
  /** "Reacondicionado · Grado A · 89 % batería", o null. */
  conditionText: string | null;
  phoneModelId: string | null;
  compatibleModelIds: string[];
};

export function ProductCard({ p }: { p: CardProduct }) {
  const off = discountPercent(p.minPriceCop, p.compareAtPriceCop);
  const isPhone = p.category === "celulares";

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground transition-shadow hover:shadow-md">
      <div className="relative">
        <ProductThumb p={p} />
        {off && (
          <Badge className="absolute top-2 left-2 rounded-full bg-sale px-2 text-[11px] font-bold text-sale-foreground">
            -{off}%
          </Badge>
        )}
        {p.quality && (
          <Badge
            variant="secondary"
            className="absolute top-2 right-2 rounded-full bg-card/90 px-2 text-[10px] font-bold tracking-wide uppercase"
          >
            {qualityLabel[p.quality]}
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-[11px] font-semibold text-muted-foreground">{p.brand}</p>
        <h3 className="line-clamp-2 text-[13.5px] leading-snug font-bold sm:text-sm">{p.name}</h3>
        {p.conditionText ? (
          <p className="text-[11px] leading-snug font-semibold text-success">{p.conditionText}</p>
        ) : isPhone ? (
          <p className="text-[11px] leading-snug font-semibold text-success">Nuevo · Garantía de marca</p>
        ) : null}

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="min-w-0">
            {p.compareAtPriceCop ? (
              <p className="text-[11px] whitespace-nowrap text-muted-foreground line-through">
                {formatCop(p.compareAtPriceCop)}
              </p>
            ) : isPhone ? (
              <p className="text-[11px] font-semibold text-muted-foreground">desde</p>
            ) : null}
            <p className="text-base leading-tight font-extrabold whitespace-nowrap">{formatCop(p.minPriceCop)}</p>
          </div>
          {/* Agregar al carrito se conecta en WEB-08 */}
          <button
            type="button"
            disabled={!p.inStock}
            aria-label={`Agregar ${p.name} al carrito`}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-90 disabled:bg-muted disabled:text-muted-foreground"
          >
            <Plus className="size-[18px]" strokeWidth={3} aria-hidden />
          </button>
        </div>
        {!p.inStock && <p className="text-[11px] font-semibold text-destructive">Agotado</p>}
      </div>
    </article>
  );
}

/**
 * Foto del producto. Mientras el catálogo use imágenes de relleno (placehold.co),
 * se muestra el ícono de la categoría; con fotos reales (Cloudinary) se usará next/image.
 */
function ProductThumb({ p }: { p: CardProduct }) {
  const Icon = categoryMeta[p.category].icon;
  return (
    <div className="grid aspect-square place-items-center bg-gradient-to-b from-muted to-secondary">
      <Icon className="size-14 text-muted-foreground/60" strokeWidth={1.25} aria-hidden />
    </div>
  );
}
