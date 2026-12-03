import type { Metadata } from "next";
import { CheckoutFlow } from "@/components/checkout/checkout-flow";
import { getStoreInfo } from "@/lib/api";
import { activePaymentMethods } from "@/lib/payment";

export const metadata: Metadata = { title: "Finalizar compra", robots: { index: false } };

export default async function CheckoutPage() {
  const store = await getStoreInfo();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:pt-6">
      <CheckoutFlow
        store={{
          pickupEnabled: store.pickupEnabled,
          tradeInEnabled: store.tradeInEnabled,
          address: store.address,
          city: store.city,
          department: store.department,
          hours: store.hours,
          paymentMethods: activePaymentMethods(store.paymentMethods),
          shippingZones: store.shippingZones ?? [],
        }}
      />
    </div>
  );
}
