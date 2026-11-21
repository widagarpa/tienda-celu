import Link from "next/link";
import { Search } from "lucide-react";
import { HomeCatalog } from "@/components/home/home-catalog";
import { Hero } from "@/components/home/hero";
import { TrustStrip } from "@/components/home/trust-strip";
import type { CardProduct } from "@/components/catalog/product-card";
import { conditionLabel, phoneModels, products, toSummary } from "@/lib/catalog";

export default function Home() {
  // Datos de los fixtures del contrato; se cambian por la API en WEB-04.
  const cards: CardProduct[] = products.map((p) => ({
    ...toSummary(p),
    conditionText: conditionLabel(p),
    phoneModelId: p.phoneModelId ?? null,
    compatibleModelIds: p.compatibleModelIds,
  }));
  const models = phoneModels.map(({ id, name, brand }) => ({ id, name, brand }));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pt-4 sm:pt-6">
      <Link
        href="/buscar"
        className="flex h-12 items-center gap-2.5 rounded-lg border bg-card px-4 text-[14px] text-muted-foreground transition-colors hover:border-primary/40"
      >
        <Search className="size-[18px] shrink-0" aria-hidden />
        <span className="truncate">Busca: iPhone 13, forro, control play 5…</span>
      </Link>

      <Hero />
      <TrustStrip />
      <HomeCatalog products={cards} phoneModels={models} />
    </div>
  );
}
