import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { DEFAULT_TRADE_IN_PRICING, TradeInPriceListResponse, TradeInSettings, tradeInEndpoints } from "@tienda-celu/contracts";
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
  const [user, data, models, settings] = await Promise.all([
    requireStaff(),
    adminGet(TradeInPriceListResponse, tradeInEndpoints.adminPrices.path),
    listPhoneModels(),
    adminGet(TradeInSettings, tradeInEndpoints.adminSettings.path),
  ]);
  const discountPct = (settings.pricing ?? DEFAULT_TRADE_IN_PRICING).newPriceDiscountPct;
  return (
    <>
      <PageHeader
        back={{ href: "/admin/retomas", label: "Retomas" }}
        title="Precios de retoma"
        subtitle={`Pon el precio de cada modelo NUEVO: pagamos hasta el ${100 - discountPct} % y la calculadora descuenta según el estado.`}
        action={
          <Link
            href="/admin/retomas/reglas"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-semibold hover:bg-accent"
          >
            <SlidersHorizontal className="size-4" aria-hidden /> Reglas
          </Link>
        }
      />
      <TradeInPrices rows={data.items} phoneModels={models.items} canEdit={user.role === "admin"} discountPct={discountPct} />
    </>
  );
}
