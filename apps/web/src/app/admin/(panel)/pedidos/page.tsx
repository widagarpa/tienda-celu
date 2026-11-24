import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AdminOrderListResponse, OrderStatus, adminEndpoints } from "@tienda-celu/contracts";
import { EmptyState, FilterChips, PageHeader, PageSkeleton, Pager, SearchBox, StatusPill, withQuery } from "@/components/admin/ui";
import { adminGet } from "@/lib/admin/api";
import { formatDateTime, isToShip, orderBadge, orderStatusLabel, orderStatusOrder } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";
import { paymentLabel } from "@/lib/payment";

export const metadata: Metadata = { title: "Pedidos" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Filtro propio del panel (la API filtra por un solo estado): pagados + contraentrega pendientes. */
const TO_SHIP = "por_despachar";

async function toShipOrders(q: string | undefined) {
  const path = adminEndpoints.listOrders.path;
  const [paid, pending] = await Promise.all([
    adminGet(AdminOrderListResponse, path, { status: "pagado", q, pageSize: 60 }),
    adminGet(AdminOrderListResponse, path, { status: "pendiente", q, pageSize: 60 }),
  ]);
  const items = [...paid.items, ...pending.items.filter(isToShip)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const truncated = paid.total > paid.items.length || pending.total > pending.items.length;
  return { items, total: items.length, page: 1, pageSize: Math.max(1, items.length), truncated };
}

export default function AdminOrdersPage({ searchParams }: PageProps<"/admin/pedidos">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OrdersView searchParams={searchParams} />
    </Suspense>
  );
}

async function OrdersView({ searchParams }: Pick<PageProps<"/admin/pedidos">, "searchParams">) {
  const sp = await searchParams;
  const toShipView = one(sp.estado) === TO_SHIP;
  const statusParsed = OrderStatus.safeParse(one(sp.estado));
  const status = !toShipView && statusParsed.success ? statusParsed.data : undefined;
  const filter = toShipView ? TO_SHIP : status;
  const q = one(sp.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const data = toShipView
    ? await toShipOrders(q)
    : { ...(await adminGet(AdminOrderListResponse, adminEndpoints.listOrders.path, { status, q, page, pageSize: 20 })), truncated: false };

  return (
    <>
      <PageHeader title="Pedidos" subtitle={`${data.total} ${data.total === 1 ? "pedido" : "pedidos"}`} />
      <SearchBox action="/admin/pedidos" defaultValue={q} placeholder="Código, nombre o WhatsApp" hidden={{ estado: filter }} />
      <FilterChips
        active={filter ?? "todos"}
        items={[
          { key: "todos", label: "Todos", href: withQuery("/admin/pedidos", { q }) },
          { key: TO_SHIP, label: "Por despachar", href: withQuery("/admin/pedidos", { estado: TO_SHIP, q }) },
          ...orderStatusOrder.map((s) => ({ key: s, label: orderStatusLabel[s], href: withQuery("/admin/pedidos", { estado: s, q }) })),
        ]}
      />
      {data.truncated && <p className="mb-2 text-[12.5px] text-muted-foreground">Se muestran los 120 más recientes.</p>}

      {data.items.length === 0 ? (
        <EmptyState>{toShipView ? "No hay pedidos por despachar." : q || status ? "No hay pedidos con ese filtro." : "Todavía no hay pedidos."}</EmptyState>
      ) : (
        <ul className="space-y-2">
          {data.items.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/pedidos/${o.code}`} className="block rounded-xl border bg-card p-3.5 transition-colors hover:border-primary/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[15px] font-extrabold tracking-wider">{o.code}</span>
                  <StatusPill tone={orderBadge(o).tone}>{orderBadge(o).label}</StatusPill>
                </div>
                <div className="mt-1 flex items-end justify-between gap-2">
                  <div className="min-w-0 text-[13px] text-muted-foreground">
                    <p className="truncate font-semibold text-foreground">{o.customerName}</p>
                    <p className="truncate">
                      {o.city} · {o.itemCount} {o.itemCount === 1 ? "producto" : "productos"} · {paymentLabel[o.paymentMethod]}
                    </p>
                    <p>{formatDateTime(o.createdAt)}</p>
                  </div>
                  <span className="shrink-0 text-[15px] font-extrabold">{formatCop(o.totalCop)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => withQuery("/admin/pedidos", { estado: filter, q, page: p })} />
    </>
  );
}
