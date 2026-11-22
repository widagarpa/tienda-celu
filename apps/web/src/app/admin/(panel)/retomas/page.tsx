import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Tags } from "lucide-react";
import { AdminTradeInListResponse, TradeInStatus, tradeInEndpoints } from "@tienda-celu/contracts";
import { EmptyState, FilterChips, PageHeader, Pager, SearchBox, StatusPill, withQuery, PageSkeleton } from "@/components/admin/ui";
import { adminGet } from "@/lib/admin/api";
import { formatDate, formatDateTime, tradeInStatusLabel, tradeInStatusOrder, tradeInTone } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";

export const metadata: Metadata = { title: "Retomas" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function AdminTradeInsPage(props: PageProps<"/admin/retomas">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminTradeInsPageView {...props} />
    </Suspense>
  );
}

async function AdminTradeInsPageView({ searchParams }: PageProps<"/admin/retomas">) {
  const sp = await searchParams;
  const st = TradeInStatus.safeParse(one(sp.estado));
  const status = st.success ? st.data : undefined;
  const q = one(sp.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const data = await adminGet(AdminTradeInListResponse, tradeInEndpoints.adminList.path, { status, q, page, pageSize: 20 });

  return (
    <>
      <PageHeader
        title="Retomas"
        subtitle={`${data.total} ${data.total === 1 ? "solicitud" : "solicitudes"}`}
        action={
          <Link
            href="/admin/retomas/precios"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-semibold hover:bg-accent"
          >
            <Tags className="size-4" aria-hidden /> Precios
          </Link>
        }
      />
      <SearchBox action="/admin/retomas" defaultValue={q} placeholder="Código, nombre o WhatsApp" hidden={{ estado: status }} />
      <FilterChips
        active={status ?? "todas"}
        items={[
          { key: "todas", label: "Todas", href: withQuery("/admin/retomas", { q }) },
          ...tradeInStatusOrder.map((s) => ({ key: s, label: tradeInStatusLabel[s], href: withQuery("/admin/retomas", { estado: s, q }) })),
        ]}
      />

      {data.items.length === 0 ? (
        <EmptyState>{q || status ? "No hay retomas con ese filtro." : "Todavía no hay solicitudes de retoma."}</EmptyState>
      ) : (
        <ul className="space-y-2">
          {data.items.map((r) => (
            <li key={r.code}>
              <Link href={`/admin/retomas/${r.code}`} className="block rounded-xl border bg-card p-3.5 transition-colors hover:border-primary/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[15px] font-extrabold tracking-wider">{r.code}</span>
                  <StatusPill tone={tradeInTone[r.status]}>{tradeInStatusLabel[r.status]}</StatusPill>
                </div>
                <div className="mt-1 flex items-end justify-between gap-2">
                  <div className="min-w-0 text-[13px] text-muted-foreground">
                    <p className="truncate font-semibold text-foreground">
                      {r.deviceName} · {r.storageGb} GB
                    </p>
                    <p className="truncate">
                      {r.customerName} · {r.valuationMode === "en_linea" ? "Fotos por WhatsApp" : "Valoración en tienda"}
                      {r.handover === "domicilio" && " · recoger"}
                    </p>
                    <p>
                      {formatDateTime(r.createdAt)}
                      {r.preferredDate && ` · cita ${formatDate(`${r.preferredDate}T12:00:00-05:00`)}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[15px] font-extrabold">{formatCop(r.finalOfferCop ?? r.estimateCop)}</p>
                    <p className="text-[11.5px] text-muted-foreground">{r.finalOfferCop ? "oferta" : "estimado"}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => withQuery("/admin/retomas", { estado: status, q, page: p })} />
    </>
  );
}
