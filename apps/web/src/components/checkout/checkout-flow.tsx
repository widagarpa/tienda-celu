"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, Loader2 } from "lucide-react";
import type { CheckoutResponse, FulfillmentMethod, PaymentMethod, ShippingZone, ShippingZoneId } from "@tienda-celu/contracts";
import { buttonVariants } from "@/components/ui/button";
import { readCheckoutDraft, updateCheckoutDraft } from "@/lib/checkout-draft";
import { useCartQuote } from "@/lib/use-cart-quote";
import { useHydrated } from "@/lib/use-hydrated";
import { CheckoutForm } from "./checkout-form";
import { OrderConfirmation } from "./order-confirmation";

export type CheckoutStore = {
  pickupEnabled: boolean;
  tradeInEnabled: boolean;
  address: string;
  city: string;
  department: string;
  hours: string;
  /** Medios de pago activos, en el orden en que se muestran (lib/payment). */
  paymentMethods: PaymentMethod[];
  /** (0.18.0) Zonas de domicilio con su precio (solo envíos locales). */
  shippingZones: ShippingZone[];
};

/** Página de checkout: formulario → confirmación (WEB-09, WEB-21). */
export function CheckoutFlow({ store }: { store: CheckoutStore }) {
  // Forma de entrega y retoma viven aquí porque cambian la cotización (envío y descuento).
  // Arrancan del borrador (lib/checkout-draft) si el cliente ya había empezado en esta pestaña.
  // En el servidor el borrador está vacío; no cambia el HTML inicial (el formulario sale después).
  const [fulfillment, setFulfillmentState] = useState<FulfillmentMethod>(() =>
    store.pickupEnabled ? (readCheckoutDraft().fulfillment ?? "domicilio") : "domicilio",
  );
  const [tradeInCode, setTradeInCodeState] = useState(() => (store.tradeInEnabled ? (readCheckoutDraft().tradeInCode ?? "") : ""));
  const [couponCode, setCouponCodeState] = useState(() => readCheckoutDraft().couponCode ?? "");
  const [zone, setZoneState] = useState<ShippingZoneId | undefined>(() => readCheckoutDraft().zone);
  // Con retoma el cliente entrega su equipo y recibe el nuevo en la tienda: no hay domicilio.
  const withTradeIn = !!tradeInCode && store.pickupEnabled;
  const effectiveFulfillment: FulfillmentMethod = withTradeIn ? "recoger_en_tienda" : fulfillment;
  const { items, quote, error, pending } = useCartQuote({ fulfillmentMethod: effectiveFulfillment, tradeInCode, couponCode, zone });
  const [done, setDone] = useState<CheckoutResponse | null>(null);
  const hydrated = useHydrated();

  function setFulfillment(f: FulfillmentMethod) {
    setFulfillmentState(f);
    updateCheckoutDraft({ fulfillment: f });
  }
  function setTradeInCode(code: string) {
    setTradeInCodeState(code);
    updateCheckoutDraft({ tradeInCode: code || undefined });
  }

  function setCouponCode(code: string) {
    setCouponCodeState(code);
    updateCheckoutDraft({ couponCode: code || undefined });
  }

  function setZone(z: ShippingZoneId) {
    setZoneState(z);
    updateCheckoutDraft({ zone: z });
  }

  if (done) return <OrderConfirmation result={done} store={store} />;

  // El HTML inicial no conoce el carrito (vive en el celular): hasta leerlo se muestra "Preparando…".
  if (hydrated && items.length === 0) {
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
          fulfillment={effectiveFulfillment}
          onFulfillmentChange={setFulfillment}
          tradeInCode={tradeInCode}
          onTradeInCodeChange={setTradeInCode}
          couponCode={couponCode}
          onCouponCodeChange={setCouponCode}
          zone={zone}
          onZoneChange={setZone}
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
