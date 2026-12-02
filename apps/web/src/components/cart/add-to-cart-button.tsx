"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { cart } from "@/lib/cart";
import { cn } from "@/lib/utils";

/** Botón redondo "+" de las tarjetas. Muestra un ✓ un momento al agregar. */
export function AddToCartIconButton({
  variantId,
  productName,
  className,
}: {
  variantId: string | null;
  productName: string;
  className?: string;
}) {
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      disabled={!variantId}
      aria-label={variantId ? `Agregar ${productName} al carrito` : `${productName} agotado`}
      onClick={(e) => {
        e.preventDefault(); // la tarjeta es un enlace
        if (!variantId) return;
        cart.add(variantId);
        setAdded(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setAdded(false), 1200);
      }}
      className={cn(
        "relative z-10 grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,color,scale] active:scale-90",
        // Se ve de 36 px, pero se puede tocar en 44 × 44 (lo recomendado para el dedo).
        "before:absolute before:-inset-1 before:rounded-full before:content-['']",
        added ? "bg-success text-success-foreground" : "bg-cta text-cta-foreground",
        "disabled:bg-muted disabled:text-muted-foreground",
        className,
      )}
    >
      {added ? <Check className="size-[18px]" strokeWidth={3} aria-hidden /> : <Plus className="size-[18px]" strokeWidth={3} aria-hidden />}
      <span className="sr-only" aria-live="polite">
        {added ? "Agregado al carrito" : ""}
      </span>
    </button>
  );
}
