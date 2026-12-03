import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AdminProductListResponse, Category, adminEndpoints } from "@tienda-celu/contracts";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { EmptyState, FilterChips, PageHeader, Pager, SearchBox, StatusPill, withQuery, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";
import { listSubcategories } from "@/lib/api";
import { categoryMeta, subcategoryName } from "@/lib/categories";
import { contractCategories } from "@/lib/contract-categories";
import { formatCop } from "@/lib/format";

export const metadata: Metadata = { title: "Productos" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function AdminProductsPage(props: PageProps<"/admin/productos">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminProductsPageView {...props} />
    </Suspense>
  );
}

async function AdminProductsPageView({ searchParams }: PageProps<"/admin/productos">) {
  const [sp, user] = await Promise.all([searchParams, requireStaff()]);
  const cat = Category.safeParse(one(sp.categoria));
  const category = cat.success ? cat.data : undefined;
  const q = one(sp.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const [data, subcategories] = await Promise.all([
    adminGet(AdminProductListResponse, adminEndpoints.listProducts.path, { q, category, page, pageSize: 30 }),
    listSubcategories(),
  ]);

  return (
    <>
      <PageHeader
        title="Productos"
        subtitle={`${data.total} en el catálogo`}
        action={
          user.role === "admin" && (
            <Link href="/admin/productos/nuevo" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground">
              <Plus className="size-4" aria-hidden /> Nuevo
            </Link>
          )
        }
      />
      <SearchBox action="/admin/productos" defaultValue={q} placeholder="Nombre, marca o SKU" hidden={{ categoria: category }} />
      <FilterChips
        active={category ?? "todas"}
        items={[
          { key: "todas", label: "Todas", href: withQuery("/admin/productos", { q }) },
          ...contractCategories.map((c) => ({ key: c, label: categoryMeta[c].label, href: withQuery("/admin/productos", { categoria: c, q }) })),
        ]}
      />

      {data.items.length === 0 ? (
        <EmptyState>{q || category ? "No hay productos con ese filtro." : "Todavía no hay productos."}</EmptyState>
      ) : (
        <ul className="space-y-2">
          {data.items.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/productos/${p.id}`} className="flex gap-3 rounded-xl border bg-card p-2.5 transition-colors hover:border-primary/40">
                <ProductThumb category={p.category} src={p.imageUrl} alt="" sizes="64px" className="size-16 shrink-0 rounded-lg" iconClassName="size-7" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="text-[12.5px] text-muted-foreground">
                    {p.brand}
                    {p.subcategory && ` · ${subcategoryName(subcategories, p.category, p.subcategory)}`} · {p.variantCount}{" "}
                    {p.variantCount === 1 ? "variante" : "variantes"} · desde {formatCop(p.minPriceCop)}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <StatusPill tone={p.totalStock === 0 ? "bad" : p.lowStockVariants > 0 ? "warn" : "neutral"} className="h-5.5 text-[11.5px]">
                      {p.totalStock === 0 ? "Agotado" : `${p.totalStock} en stock`}
                      {p.totalStock > 0 && p.lowStockVariants > 0 && " · pocas"}
                    </StatusPill>
                    {!p.isActive && (
                      <StatusPill tone="neutral" className="h-5.5 text-[11.5px]">
                        Oculto
                      </StatusPill>
                    )}
                    {p.isFeatured && (
                      <StatusPill tone="info" className="h-5.5 text-[11.5px]">
                        Destacado
                      </StatusPill>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => withQuery("/admin/productos", { categoria: category, q, page: p })} />
    </>
  );
}
