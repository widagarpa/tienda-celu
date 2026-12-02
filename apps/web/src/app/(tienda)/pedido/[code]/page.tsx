import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Ban, Check, ChevronLeft, CircleAlert, CircleCheck, Clock, PackageCheck, Truck, Wallet } from "lucide-react";
import { PAYMENT_PROOF_MAX_BYTES, type OrderStatus, type OrderTracking } from "@tienda-celu/contracts";
import { PaymentProofUpload } from "@/components/order/payment-proof-upload";
import { TrackForm } from "@/components/order/track-form";
import { WompiRetry } from "@/components/order/wompi-retry";
import { trackOrder, verifyWompiPayment } from "@/lib/api";
import { formatCop } from "@/lib/format";
import { normalizeOrderCode } from "@/lib/order-code";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Estado de tu pedido", robots: { index: false } };

/** WEB-12: estado del pedido por código. Sin datos personales (solo ciudad). */
export default function OrderStatusPage({ params, searchParams }: PageProps<"/pedido/[code]">) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-3 sm:pt-6">
      <Link
        href="/pedido"
        className="-ml-2 inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted-foreground hover:bg-accent"
      >
        <ChevronLeft className="size-4" aria-hidden /> Otro pedido
      </Link>
      <Suspense fallback={<div className="mt-3 h-72 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Buscando tu pedido" />}>
        {Promise.all([params, searchParams]).then(([{ code }, { id }]) => (
          // Wompi devuelve al cliente con ?id=<transacción> (API-11).
          <OrderStatusView rawCode={decodeURIComponent(code)} transactionId={typeof id === "string" ? id : undefined} />
        ))}
      </Suspense>
    </div>
  );
}

async function OrderStatusView({ rawCode, transactionId }: { rawCode: string; transactionId?: string }) {
  const code = normalizeOrderCode(rawCode);
  // Al volver de Wompi se consulta la transacción primero, para no mostrar "pendiente" si ya pagó.
  const verified = code && transactionId ? await verifyWompiPayment(transactionId) : null;
  const order = verified?.code === code ? verified : code ? await trackOrder(code) : null;

  if (!order) {
    return (
      <div className="mt-3 space-y-4">
        <div className="rounded-xl border border-dashed bg-card p-5">
          <p className="font-bold">No encontramos el pedido {code ?? `“${rawCode}”`}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Revisa el código. Si acabas de comprar, espera unos minutos o escríbenos por WhatsApp.
          </p>
        </div>
        <TrackForm defaultValue={code ?? rawCode} />
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-4">
      <div>
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Pedido</p>
        <h1 className="font-mono text-2xl font-extrabold tracking-widest">{order.code}</h1>
        <p className="text-sm text-muted-foreground">
          Hecho el {formatDate(order.createdAt)} · Envío a {order.city}
        </p>
      </div>

      <StatusSteps order={order} />

      {order.paymentMethod === "wompi" && <WompiStatus order={order} justPaid={!!transactionId} />}

      {/* WEB-14: comprobante de transferencia mientras el pago no esté confirmado */}
      {order.paymentMethod === "transferencia" && (order.status === "pendiente" || order.status === "pago_en_revision") && (
        <PaymentProofUpload code={order.code} alreadySent={!!order.hasPaymentProof || order.status === "pago_en_revision"} maxBytes={PAYMENT_PROOF_MAX_BYTES} />
      )}

      <div className="rounded-xl border bg-card p-4">
        <p className="text-sm font-bold">Productos</p>
        <ul className="mt-2 space-y-1 text-[13.5px]">
          {order.items.map((i, idx) => (
            <li key={idx}>
              {i.quantity} × {i.productName} <span className="text-muted-foreground">({i.variantLabel})</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t pt-2 text-sm">
          Total <span className="font-extrabold">{formatCop(order.totalCop)}</span>
        </p>
      </div>

      <a
        href={whatsappLink(`¡Hola! Quiero saber cómo va mi pedido ${order.code}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 w-full items-center justify-center rounded-full bg-whatsapp text-[15px] font-bold text-whatsapp-foreground"
      >
        Preguntar por WhatsApp
      </a>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pago en línea (Wompi, API-11)
// ---------------------------------------------------------------------------

function WompiStatus({ order, justPaid }: { order: OrderTracking; justPaid: boolean }) {
  const status = order.payment?.status ?? "PENDING";
  if (status === "APPROVED") {
    if (!justPaid) return null; // la línea de tiempo ya dice "Pago confirmado"
    return (
      <div role="status" className="flex gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
        <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
        <div className="text-sm">
          <p className="font-bold">¡Pago aprobado!</p>
          <p>Ya estamos alistando tu pedido. Te escribimos por WhatsApp.</p>
        </div>
      </div>
    );
  }
  if (order.status !== "pendiente") return null;

  // Acaba de pagar y Wompi aún no confirma (PSE puede tardar): no se ofrece pagar otra vez.
  if (status === "PENDING" && justPaid) {
    return (
      <div role="status" className="flex gap-3 rounded-xl border bg-card p-4">
        <Clock className="size-5 shrink-0 text-primary" aria-hidden />
        <div className="text-sm">
          <p className="font-bold">Tu pago está en proceso</p>
          <p>Wompi nos lo confirma en unos minutos. Vuelve a abrir esta página para ver si ya quedó.</p>
        </div>
      </div>
    );
  }

  const failed = status !== "PENDING";
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex gap-3" role={failed ? "alert" : undefined}>
        {failed ? <CircleAlert className="size-5 shrink-0 text-sale" aria-hidden /> : <Wallet className="size-5 shrink-0 text-primary" aria-hidden />}
        <div className="text-sm">
          <p className="font-bold">{failed ? "No se pudo hacer el pago" : "Falta pagar tu pedido"}</p>
          <p>
            {failed ? "No te cobramos nada. Puedes intentarlo de nuevo con otra tarjeta o con PSE." : "Paga con tarjeta, PSE o Nequi en la página segura de Wompi."}
            {order.payment && ` Tienes hasta el ${formatDate(order.payment.expiresAt)}; después el pedido se cancela solo.`}
          </p>
        </div>
      </div>
      <WompiRetry code={order.code} label={failed ? "Intentar de nuevo" : "Pagar ahora"} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Línea de tiempo
// ---------------------------------------------------------------------------

const STEPS: { status: OrderStatus; label: string; icon: typeof Clock }[] = [
  { status: "pendiente", label: "Pedido recibido", icon: Clock },
  { status: "pagado", label: "Pago confirmado", icon: Wallet },
  { status: "enviado", label: "En camino", icon: Truck },
  { status: "entregado", label: "Entregado", icon: PackageCheck },
];

/** Posición de cada estado en la línea (pago_en_revision cuenta como paso 1 en curso). */
const RANK: Record<OrderStatus, number> = {
  pendiente: 0,
  pago_en_revision: 0,
  pagado: 1,
  enviado: 2,
  entregado: 3,
  cancelado: -1,
};

const HINT: Record<OrderStatus, string> = {
  pendiente: "Te escribimos por WhatsApp para confirmar y coordinar el pago.",
  pago_en_revision: "Recibimos tu comprobante. Estamos confirmando el pago.",
  pagado: "Estamos alistando tu pedido para enviarlo.",
  enviado: "Tu pedido va en camino.",
  entregado: "¡Listo! Gracias por comprarnos.",
  cancelado: "Este pedido fue cancelado. Si tienes dudas, escríbenos.",
};

function StatusSteps({ order }: { order: OrderTracking }) {
  if (order.status === "cancelado") {
    return (
      <div className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-4">
        <Ban className="size-5 shrink-0 text-destructive" aria-hidden />
        <div>
          <p className="font-bold text-destructive">Pedido cancelado</p>
          <p className="text-sm">{HINT.cancelado}</p>
        </div>
      </div>
    );
  }

  const current = RANK[order.status];
  const entry = (s: OrderStatus) => order.statusHistory.findLast((h) => h.status === s);
  // 0.3.0: con recoger en tienda, "enviado" significa "listo para recoger".
  const pickup = order.fulfillmentMethod === "recoger_en_tienda";
  const hint =
    pickup && order.status === "enviado"
      ? "¡Tu pedido está listo! Recógelo en la tienda con tu código."
      : pickup && order.status === "pagado"
        ? "Estamos alistando tu pedido para que lo recojas."
        : HINT[order.status];
  const stepLabel = (s: (typeof STEPS)[number]) =>
    pickup && s.status === "enviado" ? "Listo para recoger" : pickup && s.status === "entregado" ? "Recogido" : s.label;

  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="mb-4 text-sm font-semibold">{hint}</p>
      <ol className="space-y-0">
        {STEPS.map((step, i) => {
          const done = i < current || (i === current && order.status === "entregado");
          const now = i === current && !done;
          const Icon = step.icon;
          const h = entry(step.status);
          // Notas del admin útiles para el cliente (ej. "Guía Servientrega 123456"); el paso 1 ya tiene su texto.
          const note = i > 0 ? h?.note : undefined;
          return (
            <li key={step.status} className="relative flex gap-3 pb-5 last:pb-0" aria-current={now ? "step" : undefined}>
              {i < STEPS.length - 1 && (
                <span
                  className={cn("absolute top-9 bottom-1 left-[17px] w-0.5 rounded", i < current ? "bg-success" : "bg-border")}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "relative grid size-9 shrink-0 place-items-center rounded-full border-2",
                  done && "border-success bg-success text-success-foreground",
                  now && "border-primary bg-accent text-primary",
                  !done && !now && "border-border bg-card text-muted-foreground",
                )}
              >
                {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : <Icon className="size-4" aria-hidden />}
              </span>
              <div className="pt-1.5">
                <p className={cn("text-sm font-bold", !done && !now && "text-muted-foreground")}>
                  {stepLabel(step)}
                  {now && order.status === "pago_en_revision" && " · revisando pago"}
                </p>
                {h && <p className="text-xs text-muted-foreground">{formatDate(h.at)}</p>}
                {note && <p className="mt-0.5 text-[13px] font-medium">{note}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

function formatDate(iso: string) {
  return dateFmt.format(new Date(iso));
}
