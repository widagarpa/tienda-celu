import Link from "next/link";
import { Search } from "lucide-react";
import { HomeCatalog } from "@/components/home/home-catalog";
import { Hero } from "@/components/home/hero";
import { TrustStrip } from "@/components/home/trust-strip";
import { listCatalogForHome, listPhoneModels } from "@/lib/api";
import { toCard } from "@/lib/product-helpers";

export default async function Home() {
  const [catalog, models] = await Promise.all([listCatalogForHome(), listPhoneModels()]);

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
      <HomeCatalog
        products={catalog.map(toCard)}
        phoneModels={models.items.map(({ id, name, brand }) => ({ id, name, brand }))}
      />
    </div>
  );
}
