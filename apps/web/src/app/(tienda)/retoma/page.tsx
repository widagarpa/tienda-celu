import type { Metadata } from "next";
import { Repeat } from "lucide-react";
import { TradeInFlow, type TargetPhone } from "@/components/tradein/trade-in-flow";
import { getStoreInfo, listAllProducts, listTradeInModels } from "@/lib/api";

export const metadata: Metadata = {
  title: "Retoma: usa tu celular como parte de pago",
  description:
    "Calcula cuánto vale tu celular usado y úsalo como parte de pago de uno nuevo o usado. Solo en Pereira: revisión inicial en línea y se termina en la tienda.",
};

const byText = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** WEB-20: calculadora + formulario de retoma. */
export default async function RetomaPage() {
  const [store, models, phones] = await Promise.all([
    getStoreInfo(),
    listTradeInModels(),
    listAllProducts({ category: "celulares", inStockOnly: true }),
  ]);

  // Todos los celulares de la tienda con stock que se puede llevar (para calcular la diferencia a
  // pagar), por marca y nombre.
  const targets: TargetPhone[] = phones
    .flatMap((p) =>
      p.variants
        .filter((v) => v.stock > 0)
        .map((v) => ({ variantId: v.id, brand: p.brand, label: `${p.name} · ${v.label}`, priceCop: v.priceCop })),
    )
    .sort((a, b) => byText.compare(a.brand, b.brand) || byText.compare(a.label, b.label) || a.priceCop - b.priceCop);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:pt-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <Repeat className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl leading-tight font-extrabold">Retoma: tu celu como parte de pago</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuéntanos cómo está tu celular y te decimos cuánto vale. La oferta final la damos al revisarlo.
          </p>
        </div>
      </div>

      {store.tradeInEnabled ? (
        <TradeInFlow
          models={models.items.map(({ phoneModelId, name, brand, storages }) => ({ phoneModelId, name, brand, storages }))}
          targets={targets}
          store={{ address: store.address, city: store.city, hours: store.hours }}
        />
      ) : (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
          La retoma estará disponible muy pronto. Mientras tanto, escríbenos por WhatsApp.
        </p>
      )}
    </div>
  );
}
