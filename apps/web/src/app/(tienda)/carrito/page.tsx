import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { FREE_SHIPPING_FROM_COP } from "@/lib/api/shipping";

export const metadata: Metadata = { title: "Carrito", robots: { index: false } };

export default function CarritoPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 sm:pt-6">
      <h1 className="text-2xl font-extrabold">Tu carrito</h1>
      <CartView freeShippingFromCop={FREE_SHIPPING_FROM_COP} />
    </div>
  );
}
