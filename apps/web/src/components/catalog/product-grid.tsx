import { ProductCard } from "@/components/catalog/product-card";
import type { CardProduct } from "@/lib/product-helpers";
import { cn } from "@/lib/utils";

const gridClass = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";

/** Cuadrícula de tarjetas de la home y de Mi celu. */
export function ProductGrid({ products }: { products: CardProduct[] }) {
  return (
    <div className={gridClass}>
      {products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={cn(gridClass, "animate-pulse")} aria-busy="true" aria-label="Cargando productos">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="aspect-[3/4] rounded-xl bg-muted" />
      ))}
    </div>
  );
}

/** Cuando no se pudieron traer los productos (sin señal, servidor caído): reintentar sin recargar. */
export function ProductsLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card p-6 text-center text-sm">
      <p className="font-semibold">No pudimos cargar los productos.</p>
      <p className="text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 h-10 rounded-full border px-5 text-sm font-bold transition-colors hover:bg-accent"
      >
        Reintentar
      </button>
    </div>
  );
}
