import type { Metadata } from "next";
import { Suspense } from "react";
import { DEFAULT_TRADE_IN_PRICING, TradeInSettings, tradeInEndpoints } from "@tienda-celu/contracts";
import { TradeInRulesForm } from "@/components/admin/trade-in-rules-form";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";

export const metadata: Metadata = { title: "Reglas de retoma" };

/** Regla del negocio (contrato 0.6.0): % del precio nuevo, umbrales y puntos por cada respuesta. */
export default function TradeInRulesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TradeInRulesView />
    </Suspense>
  );
}

async function TradeInRulesView() {
  const [user, settings] = await Promise.all([requireStaff(), adminGet(TradeInSettings, tradeInEndpoints.adminSettings.path)]);
  return (
    <>
      <PageHeader
        back={{ href: "/admin/retomas/precios", label: "Precios" }}
        title="Reglas de retoma"
        subtitle="Cómo calculamos cuánto pagar por un celular usado."
      />
      <TradeInRulesForm settings={settings} pricing={settings.pricing ?? DEFAULT_TRADE_IN_PRICING} isDefault={!settings.pricing} canEdit={user.role === "admin"} />
    </>
  );
}
