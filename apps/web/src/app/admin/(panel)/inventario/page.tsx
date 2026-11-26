import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Category, InventoryResponse, adminEndpoints } from "@tienda-celu/contracts";
import { EmptyState, FilterChips, PageHeader, Pager, SearchBox, withQuery, PageSkeleton } from "@/components/admin/ui";
import { adminGet } from "@/lib/admin/api";
import { categoryMeta } from "@/lib/categories";
import { contractCategories } from "@/lib/contract-categories";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inventario" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Todas las variantes con su stock. "Pocas unidades" = en o bajo el umbral de alerta. */
export default function InventoryPage(props: PageProps<"/admin/inventario">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InventoryPageView {...props} />
    </Suspense>
  );
}

async function InventoryPageView({ searchParams }: PageProps<"/admin/inventario">) {
  const sp = await searchParams;
  const cat = Category.safeParse(one(sp.categoria));
  const category = cat.success ? cat.data : undefined;
  const low = one(sp.pocas) === "1";
  const q = one(sp.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const data = await adminGet(InventoryResponse, adminEndpoints.inventory.path, {
    q,
    category,
    lowStockOnly: low ? "true" : undefined,
    page,
    pageSize: 40,
  });
  const base = { categoria: category, q, pocas: low ? "1" : undefined };

  return (
    <>
      <PageHeader back={{ href: "/admin/mas", label: "Más" }} title="Inventario" subtitle={`${data.total} variantes`} />

      {data.lowStockCount > 0 && !low && (
        <Link
          href={withQuery("/admin/inventario", { ...base, pocas: "1" })}
          className="mb-3 flex items-center gap-3 rounded-xl bg-amber-100 p-3 text-amber-950 dark:bg-amber-500/15 dark:text-amber-100"
        >
          <AlertTriangle className="size-5 shrink-0" aria-hidden />
          <span className="text-[13.5px] font-semibold">
            {data.lowStockCount} {data.lowStockCount === 1 ? "variante tiene" : "variantes tienen"} pocas unidades. Ver cuáles →
          </span>
        </Link>
      )}

      <SearchBox action="/admin/inventario" defaultValue={q} placeholder="Producto, SKU o IMEI" hidden={{ categoria: category, pocas: low ? "1" : undefined }} />
      <FilterChips
        active={low ? "pocas" : (category ?? "todas")}
        items={[
          { key: "todas", label: "Todo", href: withQuery("/admin/inventario", { q }) },
          { key: "pocas", label: `Pocas unidades (${data.lowStockCount})`, href: withQuery("/admin/inventario", { q, pocas: "1" }) },
          ...contractCategories.map((c) => ({ key: c, label: categoryMeta[c].label, href: withQuery("/admin/inventario", { categoria: c, q }) })),
        ]}
      />

      {data.items.length === 0 ? (
        <EmptyState>{low ? "Nada con pocas unidades. ¡Todo bien surtido!" : "No hay variantes con ese filtro."}</EmptyState>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {data.items.map((i) => (
            <li key={i.variantId}>
              <Link href={`/admin/productos/${i.productId}`} className={cn("flex items-center gap-3 px-3.5 py-3 hover:bg-accent/50", !i.isActive && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{i.productName}</p>
                  <p className="truncate text-[12.5px] text-muted-foreground">
                    {i.label} · <span className="font-mono">{i.sku}</span>
                    {i.imei && <> · IMEI {i.imei}</>}
                  </p>
                  <p className="text-[12.5px] text-muted-foreground">{formatCop(i.priceCop)}</p>
                </div>
                <span
                  className={cn(
                    "grid min-w-12 shrink-0 place-items-center rounded-lg px-2 py-1.5 text-center tabular-nums",
                    i.stock === 0 ? "bg-destructive/10 text-destructive" : i.isLowStock ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" : "bg-secondary",
                  )}
                >
                  <span className="text-lg leading-none font-extrabold">{i.stock}</span>
                  <span className="text-[10.5px] font-semibold">alerta {i.lowStockThreshold}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => withQuery("/admin/inventario", { ...base, page: p })} />
    </>
  );
}
