"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Minus, Plus, ShoppingBag, Trash2, Truck } from "lucide-react";
import { CartSuggestions } from "@/components/cart/cart-suggestions";
import { buttonVariants } from "@/components/ui/button";
import { cart } from "@/lib/cart";
import { useCartQuote } from "@/lib/use-cart-quote";
import { formatCop } from "@/lib/format";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { orderMessage, whatsappLink } from "@/lib/whatsapp";

/** Carrito (WEB-08) + pedir por WhatsApp (WEB-10). Precios siempre del servidor. */
export function CartView({ freeShippingFromCop }: { freeShippingFromCop: number }) {
  const hydrated = useHydrated();
  const { items, quote, error, pending } = useCartQuote();

  // El HTML inicial no conoce el carrito (vive en el celular): esqueleto, nunca "Tu carrito está vacío".
  if (!hydrated) return <CartSkeleton lines={1} />;

  if (items.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center">
        <span className="grid size-16 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <ShoppingBag className="size-8" aria-hidden />
        </span>
        <p className="text-lg font-bold">Tu carrito está vacío</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          Elige tu celular en la página de inicio y te mostramos estuches, vidrios y cargadores que le sirven.
        </p>
        <Link href="/" className={buttonVariants({ className: "mt-2 h-11 rounded-full px-6" })}>
          Ver productos
        </Link>
      </div>
    );
  }

  if (!quote) {
    if (!error) return <CartSkeleton lines={Math.min(items.length, 4)} />;
    return (
      <p className="mt-10 text-center text-sm text-muted-foreground" role="alert">
        No pudimos cargar tu carrito. Revisa tu conexión e inténtalo de nuevo.
      </p>
    );
  }

  const unavailable = quote.lines.some((l) => l.available === 0 || l.quantity > l.available);
  const missingForFree = freeShippingFromCop - quote.subtotalCop;

  return (
    <>
    <div className={cn("mt-4 grid gap-5 md:grid-cols-[1fr_320px] md:items-start", pending && "opacity-80 transition-opacity")}>
      <div className="space-y-3">
        {quote.warnings.length > 0 && (
          <div className="flex gap-2 rounded-xl border border-sale/30 bg-sale/8 p-3 text-sm" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-sale" aria-hidden />
            <ul className="space-y-0.5">
              {quote.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <ul className="divide-y rounded-xl border bg-card">
          {quote.lines.map((l) => (
            <li
              key={l.variantId}
              className={cn("flex gap-3 p-3", (l.available === 0 || l.quantity > l.available) && "bg-sale/5")}
            >
              <div className="grid size-20 shrink-0 place-items-center rounded-lg bg-gradient-to-b from-muted to-secondary">
                <ShoppingBag className="size-7 text-muted-foreground/60" strokeWidth={1.5} aria-hidden />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="line-clamp-2 text-sm leading-snug font-bold">{l.productName}</p>
                <p className="text-xs text-muted-foreground">{l.variantLabel}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatCop(l.unitPriceCop)} c/u</p>
                {l.available === 0 ? (
                  <p className="mt-0.5 text-xs font-bold text-sale">Agotado · quítalo para continuar</p>
                ) : l.quantity > l.available ? (
                  <p className="mt-0.5 text-xs font-bold text-sale">Solo quedan {l.available}</p>
                ) : null}
                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                  <div className="flex items-center rounded-full border">
                    <button
                      type="button"
                      aria-label={`Quitar una unidad de ${l.productName}`}
                      onClick={() => cart.setQuantity(l.variantId, l.quantity - 1)}
                      className="grid size-9 place-items-center rounded-full"
                    >
                      {l.quantity === 1 ? <Trash2 className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
                    </button>
                    <span className="w-7 text-center text-sm font-bold tabular-nums">{l.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Agregar una unidad de ${l.productName}`}
                      disabled={l.quantity >= l.available}
                      onClick={() => cart.setQuantity(l.variantId, l.quantity + 1)}
                      className="grid size-9 place-items-center rounded-full disabled:opacity-40"
                    >
                      <Plus className="size-4" aria-hidden />
                    </button>
                  </div>
                  <p className="text-[15px] font-extrabold whitespace-nowrap">{formatCop(l.lineTotalCop)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => cart.clear()}
          className="text-xs font-semibold text-muted-foreground underline-offset-2 hover:underline"
        >
          Vaciar carrito
        </button>
      </div>

      {/* Resumen */}
      <aside className="space-y-3 rounded-xl border bg-card p-4 md:sticky md:top-20" aria-label="Resumen del pedido">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd className="font-semibold">{formatCop(quote.subtotalCop)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Envío (estimado)</dt>
            <dd className="font-semibold">{quote.shippingCop === 0 ? "Gratis" : formatCop(quote.shippingCop)}</dd>
          </div>
          {quote.discountCop > 0 && (
            <div className="flex justify-between text-success">
              <dt>Descuento</dt>
              <dd className="font-semibold">-{formatCop(quote.discountCop)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t pt-2 text-base">
            <dt className="font-bold">Total</dt>
            <dd className="font-extrabold">{formatCop(quote.totalCop)}</dd>
          </div>
        </dl>

        {missingForFree > 0 ? (
          <p className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground">
            <Truck className="size-4 shrink-0" aria-hidden />
            Te faltan {formatCop(missingForFree)} para el envío gratis
          </p>
        ) : (
          <p className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-xs font-semibold text-success">
            <Truck className="size-4 shrink-0" aria-hidden /> ¡Tienes envío gratis!
          </p>
        )}

        <Link
          href="/checkout"
          aria-disabled={unavailable}
          className={buttonVariants({
            className: cn("h-12 w-full rounded-full text-[15px] font-bold", unavailable && "pointer-events-none opacity-50"),
          })}
        >
          Continuar con la compra <ArrowRight className="size-4" aria-hidden />
        </Link>
        <a
          href={whatsappLink(orderMessage(quote, formatCop))}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={unavailable}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-full bg-whatsapp text-[15px] font-bold text-whatsapp-foreground transition-transform active:scale-[0.98]",
            unavailable && "pointer-events-none opacity-50",
          )}
        >
          Pedir por WhatsApp
        </a>
        {unavailable && (
          <p className="text-center text-xs text-muted-foreground">Ajusta las cantidades marcadas para continuar.</p>
        )}
      </aside>
    </div>
    {/* Qué más le sirve a lo que lleva: debajo del resumen, para no alejar el botón de comprar en el celular. */}
    <CartSuggestions variantIds={items.map((i) => i.variantId)} />
    </>
  );
}

/** La forma del carrito mientras llegan los precios del servidor (sin saltos cuando aparecen). */
function CartSkeleton({ lines }: { lines: number }) {
  return (
    <div
      className="mt-4 grid animate-pulse gap-5 motion-reduce:animate-none md:grid-cols-[1fr_320px] md:items-start"
      role="status"
      aria-label="Cargando tu carrito"
    >
      <ul className="divide-y rounded-xl border bg-card">
        {Array.from({ length: lines }, (_, i) => (
          <li key={i} className="flex gap-3 p-3">
            <div className="size-20 shrink-0 rounded-lg bg-muted" />
            <div className="flex flex-1 flex-col gap-2 py-1">
              <div className="h-3.5 w-3/4 rounded bg-muted" />
              <div className="h-3 w-1/3 rounded bg-muted" />
              <div className="mt-auto flex items-center justify-between gap-2">
                <div className="h-9 w-24 rounded-full bg-muted" />
                <div className="h-4 w-20 rounded bg-muted" />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="h-4 w-full rounded bg-muted" />
        <div className="h-4 w-2/3 rounded bg-muted" />
        <div className="h-12 w-full rounded-full bg-muted" />
        <div className="h-12 w-full rounded-full bg-muted" />
      </div>
    </div>
  );
}
