import type { Metadata } from "next";
import { Suspense } from "react";
import { TradeInPriceListResponse, tradeInEndpoints } from "@tienda-celu/contracts";
import { TradeInPrices } from "@/components/admin/trade-in-prices";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";
import { listPhoneModels } from "@/lib/api";

export const metadata: Metadata = { title: "Precios de retoma" };

/** Valor base (equipo perfecto) por modelo y capacidad. La calculadora descuenta según el estado. */
export default function TradeInPricesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TradeInPricesPageView />
    </Suspense>
  );
}

async function TradeInPricesPageView() {
  const [user, data, models] = await Promise.all([
    requireStaff(),
    adminGet(TradeInPriceListResponse, tradeInEndpoints.adminPrices.path),
    listPhoneModels(),
  ]);
  return (
    <>
      <PageHeader
        back={{ href: "/admin/retomas", label: "Retomas" }}
        title="Precios de retoma"
        subtitle="Lo máximo que pagamos por un equipo en perfecto estado."
      />
      <TradeInPrices rows={data.items} phoneModels={models.items} canEdit={user.role === "admin"} />
    </>
  );
}
