import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, ChevronRight, Clock, PackageCheck, Repeat, Wallet } from "lucide-react";
import { AdminOrderListResponse, AdminTradeInListResponse, InventoryResponse, adminEndpoints, tradeInEndpoints } from "@tienda-celu/contracts";
import { Card, CardTitle, StatusPill, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";
import { formatDateTime, orderBadge } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inicio" };

const count = (status: string) => adminGet(AdminOrderListResponse, adminEndpoints.listOrders.path, { status, pageSize: 1 }).then((r) => r.total);
const countTradeIn = (status: string) =>
  adminGet(AdminTradeInListResponse, tradeInEndpoints.adminList.path, { status, pageSize: 1 }).then((r) => r.total);

/** Resumen del día: lo que hay que atender primero. */
export default function AdminHome() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminHomeView />
    </Suspense>
  );
}

async function AdminHomeView() {
  const [user, pendingList, review, paid, tiNew, tiReview, tiAccepted, inventory, recent] = await Promise.all([
    requireStaff(),
    // Los pendientes de contraentrega se despachan sin esperar el pago: se cuentan aparte.
    adminGet(AdminOrderListResponse, adminEndpoints.listOrders.path, { status: "pendiente", pageSize: 60 }),
    count("pago_en_revision"),
    count("pagado"),
    countTradeIn("recibida"),
    countTradeIn("en_revision"),
    countTradeIn("aceptada"),
    adminGet(InventoryResponse, adminEndpoints.inventory.path, { lowStockOnly: "true", pageSize: 5 }),
    adminGet(AdminOrderListResponse, adminEndpoints.listOrders.path, { pageSize: 6 }),
  ]);
  const codToShip = pendingList.items.filter((o) => o.paymentMethod === "contraentrega").length;
  const toShip = paid + codToShip;
  const waitingPayment = pendingList.total - codToShip;

  return (
    <>
      <header className="mb-4">
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
          Hola, {user.name.split(" ")[0]}
        </h1>
        <p className="text-sm text-muted-foreground">Esto es lo que hay que atender.</p>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile href="/admin/pedidos?estado=pago_en_revision" icon={Wallet} label="Pagos por revisar" value={review} urgent={review > 0} />
        <Tile href="/admin/pedidos?estado=por_despachar" icon={PackageCheck} label="Por despachar" value={toShip} urgent={toShip > 0} />
        <Tile href="/admin/pedidos?estado=pendiente" icon={Clock} label="Esperando pago" value={waitingPayment} />
        <Tile href="/admin/retomas?estado=recibida" icon={Repeat} label="Retomas nuevas" value={tiNew + tiReview} urgent={tiNew > 0} />
      </div>

      {tiAccepted > 0 && (
        <Link href="/admin/retomas?estado=aceptada" className="mt-3 flex items-center gap-3 rounded-xl bg-success/12 p-3 text-success">
          <Repeat className="size-5 shrink-0" aria-hidden />
          <span className="flex-1 text-[13.5px] font-semibold">
            {tiAccepted} {tiAccepted === 1 ? "retoma aceptada espera" : "retomas aceptadas esperan"} recibir el equipo
          </span>
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}

      {inventory.lowStockCount > 0 && (
        <Card className="mt-3 border-amber-300/60">
          <CardTitle
            action={
              <Link href="/admin/inventario?pocas=1" className="text-[13px] font-semibold text-primary">
                Ver todo
              </Link>
            }
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" aria-hidden /> Pocas unidades ({inventory.lowStockCount})
            </span>
          </CardTitle>
          <ul className="divide-y text-[13.5px]">
            {inventory.items.map((i) => (
              <li key={i.variantId}>
                <Link href={`/admin/productos/${i.productId}`} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">
                    {i.productName} <span className="text-muted-foreground">· {i.label}</span>
                  </span>
                  <span className={cn("shrink-0 font-bold tabular-nums", i.stock === 0 && "text-destructive")}>{i.stock === 0 ? "Agotado" : i.stock}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-3">
        <CardTitle
          action={
            <Link href="/admin/pedidos" className="text-[13px] font-semibold text-primary">
              Ver todos
            </Link>
          }
        >
          Últimos pedidos
        </CardTitle>
        {recent.items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Todavía no hay pedidos.</p>
        ) : (
          <ul className="divide-y">
            {recent.items.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/pedidos/${o.code}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-mono text-[13.5px] font-bold">{o.code}</span>
                    <span className="block truncate text-[12.5px] text-muted-foreground">
                      {o.customerName} · {formatDateTime(o.createdAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[13.5px] font-bold">{formatCop(o.totalCop)}</span>
                    <StatusPill tone={orderBadge(o).tone} className="h-5 text-[11px]">
                      {orderBadge(o).label}
                    </StatusPill>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Tile({ href, icon: Icon, label, value, urgent }: { href: string; icon: LucideIcon; label: string; value: number; urgent?: boolean }) {
  return (
    <Link
      href={href}
      className={cn("flex flex-col gap-1 rounded-xl border bg-card p-3 transition-colors hover:border-primary/40", urgent && "border-primary/50 bg-accent/40")}
    >
      <Icon className={cn("size-5", urgent ? "text-primary" : "text-muted-foreground")} aria-hidden />
      <span className="text-2xl font-extrabold tabular-nums">{value}</span>
      <span className="text-[12.5px] leading-tight font-semibold text-muted-foreground">{label}</span>
    </Link>
  );
}
