import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AddToCartIconButton } from "@/components/cart/add-to-cart-button";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { qualityLabel } from "@/lib/categories";
import { discountPercent, formatCop } from "@/lib/format";
import type { CardProduct } from "@/lib/product-helpers";

export function ProductCard({ p }: { p: CardProduct }) {
  const off = discountPercent(p.minPriceCop, p.compareAtPriceCop);
  const isPhone = p.category === "celulares";

  return (
    <article className="group relative flex flex-col">
      {/* Sin borde ni sombra: la foto (fondo blanco) se funde con la página */}
      <div className="relative overflow-hidden rounded-xl">
        <ProductThumb category={p.category} src={p.imageUrl} alt={p.name} className="transition-transform duration-300 group-hover:scale-[1.03]" />
        {off && (
          <Badge className="absolute top-2 left-2 rounded-full bg-sale px-2 text-[11px] font-bold text-sale-foreground">
            -{off}%
          </Badge>
        )}
        {p.quality && (
          <Badge
            variant="secondary"
            className="absolute top-2 right-2 rounded-full bg-muted/90 px-2 text-[10px] font-bold tracking-wide uppercase"
          >
            {qualityLabel[p.quality]}
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 px-1 pt-2.5">
        <h3 className="line-clamp-2 text-[14px] leading-snug font-bold sm:text-[15px]">
          {/* El enlace cubre toda la tarjeta; el botón "+" queda por encima */}
          <Link href={`/p/${p.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {p.name}
          </Link>
        </h3>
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
            <p className="text-[17px] leading-tight font-extrabold whitespace-nowrap text-price">{formatCop(p.minPriceCop)}</p>
          </div>
          <AddToCartIconButton variantId={p.defaultVariantId} productName={p.name} />
        </div>
        {!p.inStock && <p className="text-[11px] font-semibold text-destructive">Agotado</p>}
      </div>
    </article>
  );
}
