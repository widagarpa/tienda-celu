"use client";

import Link from "next/link";
import { AddToCartIconButton } from "@/components/cart/add-to-cart-button";
import { ProductCard } from "@/components/catalog/product-card";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { useCartSuggestions } from "@/lib/cart-suggestions";
import { formatCop } from "@/lib/format";

/** Carrito: tarjetas de lo que le sirve a lo que lleva (estuche, vidrio, cargador para su celular). */
export function CartSuggestions({ variantIds }: { variantIds: string[] }) {
  const data = useCartSuggestions(variantIds, 4);
  if (!data?.items.length) return null;
  return (
    <section className="mt-8" aria-labelledby="cart-suggestions">
      <h2 id="cart-suggestions" className="mb-3 text-base font-bold sm:text-lg">
        {data.title}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {data.items.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  );
}

/** Checkout: dos sugerencias en filas pequeñas, para sumar algo sin salir de la compra. */
export function CheckoutSuggestions({ variantIds }: { variantIds: string[] }) {
  const data = useCartSuggestions(variantIds, 2);
  const items = data?.items.filter((p) => p.defaultVariantId) ?? [];
  if (items.length === 0) return null;
  return (
    <section className="space-y-2 border-t pt-3" aria-labelledby="checkout-suggestions">
      <h2 id="checkout-suggestions" className="text-[13px] font-bold">
        ¿Le sumas algo?
      </h2>
      <ul className="space-y-2">
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <ProductThumb category={p.category} src={p.imageUrl} alt="" sizes="48px" className="size-12 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <Link href={`/p/${p.slug}`} className="line-clamp-2 text-[13px] leading-snug font-semibold hover:underline">
                {p.name}
              </Link>
              <p className="text-[13px] font-extrabold text-price">{formatCop(p.minPriceCop)}</p>
            </div>
            <AddToCartIconButton variantId={p.defaultVariantId} productName={p.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}
