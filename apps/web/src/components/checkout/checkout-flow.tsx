"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, Loader2 } from "lucide-react";
import type { CheckoutResponse, FulfillmentMethod } from "@tienda-celu/contracts";
import { buttonVariants } from "@/components/ui/button";
import { useCartQuote } from "@/lib/use-cart-quote";
import { CheckoutForm } from "./checkout-form";
import { OrderConfirmation } from "./order-confirmation";

export type CheckoutStore = {
  pickupEnabled: boolean;
  tradeInEnabled: boolean;
  address: string;
  city: string;
  department: string;
  hours: string;
};

/** Página de checkout: formulario → confirmación (WEB-09, WEB-21). */
export function CheckoutFlow({ store }: { store: CheckoutStore }) {
  // Forma de entrega y retoma viven aquí porque cambian la cotización (envío y descuento).
  const [fulfillment, setFulfillment] = useState<FulfillmentMethod>("domicilio");
  const [tradeInCode, setTradeInCode] = useState("");
  const { items, quote, error, pending } = useCartQuote({ fulfillmentMethod: fulfillment, tradeInCode });
  const [done, setDone] = useState<CheckoutResponse | null>(null);

  if (done) return <OrderConfirmation result={done} store={store} />;

  if (items.length === 0) {
    return (
      <div className="mt-12 flex flex-col items-center gap-3 text-center">
        <p className="text-lg font-bold">No hay productos para comprar</p>
        <p className="text-sm text-muted-foreground">Agrega algo al carrito y vuelve aquí.</p>
        <Link href="/" className={buttonVariants({ className: "mt-2 h-11 rounded-full px-6" })}>
          Ver productos
        </Link>
      </div>
    );
  }

  return (
    <>
      <Link
        href="/carrito"
        className="-ml-2 inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted-foreground hover:bg-accent"
      >
        <ChevronLeft className="size-4" aria-hidden /> Carrito
      </Link>
      <h1 className="mt-1 text-2xl font-extrabold">Finalizar compra</h1>
      {quote ? (
        <CheckoutForm
          items={items}
          quote={quote}
          refreshing={pending}
          onDone={setDone}
          store={store}
          fulfillment={fulfillment}
          onFulfillmentChange={setFulfillment}
          tradeInCode={tradeInCode}
          onTradeInCodeChange={setTradeInCode}
        />
      ) : (
        <p className="mt-10 flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
          {error ? (
            "No pudimos cargar tu pedido. Revisa tu conexión e inténtalo de nuevo."
          ) : (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Preparando tu pedido…
            </>
          )}
        </p>
      )}
    </>
  );
}
