"use client";

import { useCartCount } from "@/lib/cart";
import { cn } from "@/lib/utils";

/** Burbuja con el número de unidades en el carrito. No se muestra si está vacío. */
export function CartCount({ className }: { className?: string }) {
  const count = useCartCount();
  if (count === 0) return null;
  return (
    <span
      aria-label={`${count} en el carrito`}
      className={cn(
        "grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground ring-2 ring-background",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
