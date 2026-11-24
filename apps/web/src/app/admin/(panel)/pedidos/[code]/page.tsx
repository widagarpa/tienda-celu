import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { FileText, MessageCircle } from "lucide-react";
import { AdminOrder, adminEndpoints, buildPath } from "@tienda-celu/contracts";
import { OrderStatusForm } from "@/components/admin/order-status-form";
import { Card, CardTitle, PageHeader, Row, StatusPill, PageSkeleton } from "@/components/admin/ui";
import { adminGetOrNull } from "@/lib/admin/api";
import { customerWhatsappMessage } from "@/lib/admin/customer-message";
import { formatDateTime, formatPhone, orderBadge, waToCustomer } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";
import { normalizeOrderCode } from "@/lib/order-code";
import { paymentLabel } from "@/lib/payment";

export const metadata: Metadata = { title: "Pedido" };

export default function AdminOrderPage(props: PageProps<"/admin/pedidos/[code]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminOrderPageView {...props} />
    </Suspense>
  );
}

async function AdminOrderPageView({ params }: PageProps<"/admin/pedidos/[code]">) {
  const code = normalizeOrderCode(decodeURIComponent((await params).code));
  if (!code) notFound();
  const order = await adminGetOrNull(AdminOrder, buildPath(adminEndpoints.getOrder.path, { code }));
  if (!order) notFound();
  const pickup = order.fulfillmentMethod === "recoger_en_tienda";
  const waMessage = customerWhatsappMessage(order);

  return (
    <>
      <PageHeader
        back={{ href: "/admin/pedidos", label: "Pedidos" }}
        title={order.code}
        subtitle={`Hecho el ${formatDateTime(order.createdAt)}`}
        action={<StatusPill tone={orderBadge(order, pickup).tone}>{orderBadge(order, pickup).label}</StatusPill>}
      />

      <div className="space-y-3">
        <OrderStatusForm code={order.code} current={order.status} next={order.allowedNextStatuses} pickup={pickup} />

        {order.paymentProof ? (
          <Card>
            <CardTitle>Comprobante de pago</CardTitle>
            <dl>
              <Row label="Subido">{formatDateTime(order.paymentProof.uploadedAt)}</Row>
              <Row label="Archivo">
                {order.paymentProof.contentType === "application/pdf" ? "PDF" : "Imagen"} · {Math.max(1, Math.round(order.paymentProof.sizeBytes / 1024))} KB
              </Row>
              {order.paymentProof.note && <Row label="Nota del cliente">{order.paymentProof.note}</Row>}
            </dl>
            <a
              href={`/admin/comprobante/${order.code}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-bold text-primary-foreground"
            >
              <FileText className="size-4" aria-hidden /> Ver comprobante
            </a>
            <p className="mt-2 text-[12px] text-muted-foreground">Revisa en Nequi o en el banco que el dinero sí llegó antes de marcarlo como pagado.</p>
          </Card>
        ) : (
          order.paymentMethod === "transferencia" &&
          (order.status === "pendiente" || order.status === "pago_en_revision") && (
            <p className="rounded-xl border border-dashed bg-card p-4 text-[13.5px] text-muted-foreground">
              El cliente todavía no ha subido el comprobante en la página. Puede que te lo mande por WhatsApp.
            </p>
          )
        )}

        <Card>
          <CardTitle>Cliente</CardTitle>
          <dl>
            <Row label="Nombre">{order.customer.name}</Row>
            <Row label="WhatsApp">{formatPhone(order.customer.whatsapp)}</Row>
            {order.customer.email && <Row label="Correo">{order.customer.email}</Row>}
          </dl>
          <a
            href={waToCustomer(order.customer.whatsapp, waMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-whatsapp text-sm font-bold text-whatsapp-foreground"
          >
            <MessageCircle className="size-4" aria-hidden /> Escribirle por WhatsApp
          </a>
          <p className="mt-1.5 line-clamp-3 text-[12px] text-muted-foreground">
            Mensaje según el estado (lo puedes cambiar antes de enviarlo): «{waMessage}»
          </p>
        </Card>

        <Card>
          <CardTitle>{pickup ? "Recoge en tienda" : "Envío"}</CardTitle>
          {pickup ? (
            <p className="text-[13.5px] text-muted-foreground">El cliente pasa a recogerlo. Marca “Enviado” cuando esté listo para recoger.</p>
          ) : (
            <dl>
              <Row label="Ciudad">
                {order.shipping.city}, {order.shipping.department}
              </Row>
              <Row label="Dirección">{order.shipping.address}</Row>
              {order.shipping.neighborhood && <Row label="Barrio">{order.shipping.neighborhood}</Row>}
              {order.shipping.notes && <Row label="Indicaciones">{order.shipping.notes}</Row>}
            </dl>
          )}
        </Card>

        <Card>
          <CardTitle>Productos</CardTitle>
          <ul className="divide-y text-[13.5px]">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex justify-between gap-3 py-2">
                <span>
                  {i.quantity} × {i.productName}
                  <span className="block text-[12.5px] text-muted-foreground">{i.variantLabel}</span>
                </span>
                <span className="shrink-0 font-semibold">{formatCop(i.unitPriceCop * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-1 border-t pt-1">
            <Row label="Subtotal">{formatCop(order.subtotalCop)}</Row>
            <Row label="Envío">{order.shippingCop === 0 ? "Gratis" : formatCop(order.shippingCop)}</Row>
            {order.discountCop > 0 && (
              <Row label={order.tradeInCode ? `Descuento (retoma ${order.tradeInCode})` : "Descuento"}>− {formatCop(order.discountCop)}</Row>
            )}
            <Row label="Total">
              <span className="text-base font-extrabold">{formatCop(order.totalCop)}</span>
            </Row>
            <Row label="Pago">{paymentLabel[order.paymentMethod]}</Row>
          </dl>
        </Card>

        <Card>
          <CardTitle>Historial</CardTitle>
          <ol className="space-y-2.5">
            {[...order.statusHistory].reverse().map((h, idx) => (
              <li key={idx} className="border-l-2 border-primary/30 pl-3 text-[13.5px]">
                <p className="font-semibold">{orderBadge({ status: h.status, paymentMethod: order.paymentMethod }, pickup).label}</p>
                <p className="text-[12.5px] text-muted-foreground">{formatDateTime(h.at)}</p>
                {h.note && <p className="mt-0.5">{h.note}</p>}
              </li>
            ))}
          </ol>
        </Card>

        {order.utm?.source && (
          <p className="text-center text-[12px] text-muted-foreground">
            Llegó por {order.utm.source}
            {order.utm.campaign ? ` · ${order.utm.campaign}` : ""}
          </p>
        )}
      </div>
    </>
  );
}
