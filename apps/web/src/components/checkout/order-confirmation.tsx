"use client";

import { useState } from "react";
import Link from "next/link";
import { Banknote, CircleCheck, Copy, CopyCheck, Smartphone, Store } from "lucide-react";
import type { CheckoutResponse } from "@tienda-celu/contracts";
import type { CheckoutStore } from "./checkout-flow";
import { buttonVariants } from "@/components/ui/button";
import { formatCop } from "@/lib/format";
import { paymentLabel } from "@/lib/payment";

/** Pantalla final del checkout: código, cómo pagar, dónde recoger y aviso por WhatsApp. */
export function OrderConfirmation({ result, store }: { result: CheckoutResponse; store: CheckoutStore }) {
  const { order, payment, whatsappUrl } = result;
  const pickup = order.fulfillmentMethod === "recoger_en_tienda";
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(order.code);
      setCopied(true);
    } catch {
      /* el navegador no permitió copiar: el código queda visible */
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5 pt-2 pb-6" aria-live="polite">
      <div className="flex flex-col items-center gap-2 text-center">
        <CircleCheck className="size-14 text-success" strokeWidth={1.75} aria-hidden />
        <h1 className="text-2xl font-extrabold">¡Pedido recibido!</h1>
        <p className="text-sm text-muted-foreground">
          Gracias, {order.customer.name.split(" ")[0]}. Te escribimos al WhatsApp{" "}
          <span className="font-semibold whitespace-nowrap text-foreground">{formatPhone(order.customer.whatsapp)}</span> para
          confirmar.
        </p>
      </div>

      {pickup && (
        <div className="flex gap-3 rounded-xl bg-accent p-4 text-accent-foreground">
          <Store className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="text-sm">
            <p className="font-bold">Lo recoges en la tienda</p>
            <p>
              {store.address}, {store.city}
            </p>
            <p className="text-[12.5px] opacity-80">{store.hours} · Te avisamos por WhatsApp cuando esté listo.</p>
          </div>
        </div>
      )}

      {/* Código */}
      <div className="rounded-xl border bg-card p-4 text-center">
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Código de tu pedido</p>
        <div className="mt-1 flex items-center justify-center gap-2">
          <p className="font-mono text-3xl font-extrabold tracking-widest">{order.code}</p>
          <button
            type="button"
            onClick={copy}
            aria-label="Copiar código"
            className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            {copied ? <CopyCheck className="size-5 text-success" aria-hidden /> : <Copy className="size-5" aria-hidden />}
          </button>
        </div>
        <Link
          href={`/pedido/${order.code}`}
          className="mt-1 inline-block text-xs font-semibold text-primary underline underline-offset-2"
        >
          Ver el estado de mi pedido
        </Link>
      </div>

      {/* Cómo pagar */}
      <div className="space-y-2 rounded-xl border bg-card p-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          {payment.method === "transferencia" ? (
            <Smartphone className="size-4 text-primary" aria-hidden />
          ) : (
            <Banknote className="size-4 text-primary" aria-hidden />
          )}
          {paymentLabel[order.paymentMethod]}
        </p>
        {"instructions" in payment && <p className="text-sm leading-relaxed">{payment.instructions}</p>}
        {payment.method === "transferencia" && (
          <Link href={payment.uploadProofUrl} className={buttonVariants({ className: "h-11 w-full rounded-full" })}>
            Subir el comprobante aquí
          </Link>
        )}
        {"redirectUrl" in payment && (
          <a href={payment.redirectUrl} className={buttonVariants({ className: "h-11 w-full rounded-full" })}>
            Ir a pagar {formatCop(order.totalCop)}
          </a>
        )}
      </div>

      {/* Avisar por WhatsApp: hoy es como la tienda se entera del pedido al instante */}
      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 w-full items-center justify-center rounded-full bg-whatsapp text-[15px] font-bold text-whatsapp-foreground transition-transform active:scale-[0.98]"
        >
          {payment.method === "transferencia" ? "O envíalo por WhatsApp" : "Confirmar por WhatsApp"}
        </a>
      )}

      {/* Resumen */}
      <details className="group rounded-xl border bg-card p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold">
          Resumen · {formatCop(order.totalCop)}
          <span className="text-xs font-semibold text-primary group-open:hidden">Ver</span>
          <span className="hidden text-xs font-semibold text-primary group-open:inline">Ocultar</span>
        </summary>
        <ul className="mt-3 space-y-1.5 text-[13px]">
          {order.items.map((i) => (
            <li key={i.variantId} className="flex justify-between gap-3">
              <span>
                {i.quantity} × {i.productName} <span className="text-muted-foreground">({i.variantLabel})</span>
              </span>
              <span className="font-semibold whitespace-nowrap">{formatCop(i.unitPriceCop * i.quantity)}</span>
            </li>
          ))}
          <li className="flex justify-between border-t pt-1.5">
            <span className="text-muted-foreground">{pickup ? "Recoger en tienda" : "Envío"}</span>
            <span className="font-semibold">{order.shippingCop === 0 ? "Gratis" : formatCop(order.shippingCop)}</span>
          </li>
          {order.discountCop > 0 && (
            <li className="flex justify-between text-success">
              <span>{order.couponCode && order.tradeInCode ? "Cupón y retoma" : order.couponCode ? `Cupón ${order.couponCode}` : `Retoma ${order.tradeInCode}`}</span>
              <span className="font-semibold">−{formatCop(order.discountCop)}</span>
            </li>
          )}
        </ul>
        {!pickup && (
          <p className="mt-3 text-xs text-muted-foreground">
            Envío a {order.shipping.address}, {order.shipping.city} ({order.shipping.department}).
          </p>
        )}
      </details>

      <Link href="/" className={buttonVariants({ variant: "outline", className: "h-11 w-full rounded-full" })}>
        Seguir comprando
      </Link>
    </div>
  );
}

/** 3001234567 → "300 123 4567" */
function formatPhone(p: string) {
  return p.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
}
