import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SearchMissListResponse, adminEndpoints } from "@tienda-celu/contracts";
import { EmptyState, FilterChips, PageHeader, PageSkeleton, StatusPill, withQuery } from "@/components/admin/ui";
import { adminGet } from "@/lib/admin/api";
import { formatDateTime } from "@/lib/admin/labels";
import { categoryMeta } from "@/lib/categories";
import { searchHref } from "@/lib/search-params";

export const metadata: Metadata = { title: "Lo que buscan y no tenemos" };

const PERIODS = [7, 30, 90] as const;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Búsquedas de la tienda que no encontraron nada (contrato 0.10.0), las más buscadas primero.
 * Sirve para decidir qué traer. El conteo es aproximado: la web guarda resultados unos minutos.
 */
export default function SearchMissesPage(props: PageProps<"/admin/busquedas">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SearchMissesView {...props} />
    </Suspense>
  );
}

async function SearchMissesView({ searchParams }: PageProps<"/admin/busquedas">) {
  const asked = Number(one((await searchParams).dias));
  const days = (PERIODS as readonly number[]).includes(asked) ? asked : 30;
  const data = await adminGet(SearchMissListResponse, adminEndpoints.listSearchMisses.path, { days, limit: 100 });

  return (
    <>
      <PageHeader
        back={{ href: "/admin/mas", label: "Más" }}
        title="Lo que buscan y no tenemos"
        subtitle="Búsquedas de la tienda que no encontraron nada"
      />
      <FilterChips
        active={String(days)}
        items={PERIODS.map((d) => ({
          key: String(d),
          label: `Últimos ${d} días`,
          href: withQuery("/admin/busquedas", { dias: d === 30 ? undefined : d }),
        }))}
      />

      {data.items.length === 0 ? (
        <EmptyState>En estos días nadie buscó algo que no tengamos.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {data.items.map((m) => {
            const where = [m.category ? categoryMeta[m.category].label : null, m.phoneModelName ? `para ${m.phoneModelName}` : null]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={`${m.query}|${m.category ?? ""}|${m.phoneModelId ?? ""}`} className="rounded-xl border bg-card p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">“{m.example}”</p>
                    <p className="text-[12.5px] text-muted-foreground">{where || "En toda la tienda"}</p>
                  </div>
                  <StatusPill tone={m.count >= 5 ? "warn" : "neutral"} className="shrink-0">
                    {m.count} {m.count === 1 ? "vez" : "veces"}
                  </StatusPill>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-3 text-[12px] text-muted-foreground">
                  <span>Última vez: {formatDateTime(m.lastSearchedAt)}</span>
                  <Link
                    href={searchHref({ q: m.example, categoria: m.category })}
                    target="_blank"
                    className="inline-flex items-center gap-1 font-semibold text-primary"
                  >
                    Ver en la tienda <ExternalLink className="size-3" aria-hidden />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
