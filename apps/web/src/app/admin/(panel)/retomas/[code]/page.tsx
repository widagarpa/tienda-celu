import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { AdminTradeInRequest, buildPath, tradeInEndpoints } from "@tienda-celu/contracts";
import { ImeiCheck } from "@/components/admin/imei-check";
import { TradeInUpdateForm } from "@/components/admin/trade-in-update-form";
import { Card, CardTitle, PageHeader, Row, StatusPill, PageSkeleton } from "@/components/admin/ui";
import { adminGetOrNull } from "@/lib/admin/api";
import { formatDate, formatDateTime, formatPhone, tradeInStatusLabel, tradeInTone, waToCustomer } from "@/lib/admin/labels";
import { formatCop } from "@/lib/format";

export const metadata: Metadata = { title: "Retoma" };

const screen = { perfecta: "Perfecta", rayones_leves: "Rayones leves", rayones_marcados: "Rayones marcados", rota: "Rota" } as const;
const body = { perfecto: "Perfecto", marcas_leves: "Marcas leves", golpes: "Golpes", rota: "Rota" } as const;
const yesNo = (b: boolean | undefined) => (b === undefined ? "—" : b ? "Sí" : "No");
const REPAIR = { pantalla: "Pantalla", bateria: "Batería", camara: "Cámara", placa: "Placa", otra: "Otra" } as const;
const VERDICT = {
  comprable: { label: "Se compra", tone: "ok" },
  revision_en_tienda: { label: "Revisión en tienda", tone: "warn" },
  no_comprable: { label: "No se compra", tone: "bad" },
} as const;

export default function AdminTradeInPage(props: PageProps<"/admin/retomas/[code]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminTradeInPageView {...props} />
    </Suspense>
  );
}

async function AdminTradeInPageView({ params }: PageProps<"/admin/retomas/[code]">) {
  const code = decodeURIComponent((await params).code).toUpperCase();
  if (!/^RT-[A-Z0-9]{6}$/.test(code)) notFound();
  const r = await adminGetOrNull(AdminTradeInRequest, buildPath(tradeInEndpoints.adminGet.path, { code }));
  if (!r) notFound();
  const a = r.answers;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/retomas", label: "Retomas" }}
        title={r.code}
        subtitle={`Recibida el ${formatDateTime(r.createdAt)}`}
        action={<StatusPill tone={tradeInTone[r.status]}>{tradeInStatusLabel[r.status]}</StatusPill>}
      />
      <div className="space-y-3">
        <Card>
          <CardTitle>
            {r.device.name} · {r.device.storageGb} GB
          </CardTitle>
          <dl>
            <Row label="Estimado al cliente">
              {formatCop(r.minEstimateCop)} – {formatCop(r.estimateCop)}
            </Row>
            {r.finalOfferCop !== undefined && <Row label="Oferta final">{formatCop(r.finalOfferCop)}</Row>}
            {r.verdict && (
              <Row label="Calculadora">
                <StatusPill tone={VERDICT[r.verdict].tone}>
                  {VERDICT[r.verdict].label}
                  {r.percentOfNew !== undefined && ` · ${r.percentOfNew} % del nuevo`}
                </StatusPill>
              </Row>
            )}
            <Row label="Valoración">{r.valuationMode === "en_linea" ? "En línea (fotos por WhatsApp)" : "En la tienda"}</Row>
            <Row label="Entrega">{r.handover === "domicilio" ? "Se lo recogemos" : "Lo trae a la tienda"}</Row>
            {r.preferredDate && (
              <Row label="Día preferido">
                {formatDate(`${r.preferredDate}T12:00:00-05:00`)}
                {r.preferredTimeSlot && ` · ${r.preferredTimeSlot === "manana" ? "mañana" : "tarde"}`}
              </Row>
            )}
            {r.orderCode && (
              <Row label="Usada en el pedido">
                <Link href={`/admin/pedidos/${r.orderCode}`} className="font-mono text-primary">
                  {r.orderCode}
                </Link>
              </Row>
            )}
            <Row label="Vence">{formatDate(r.expiresAt)}</Row>
          </dl>
        </Card>

        <ImeiCheck
          code={r.code}
          imei={r.imei}
          check={r.imeiCheck}
          locked={r.status === "completada" || r.status === "cancelada" || r.status === "rechazada"}
        />

        <TradeInUpdateForm
          code={r.code}
          status={r.status}
          next={r.allowedNextStatuses}
          estimateCop={r.estimateCop}
          finalOfferCop={r.finalOfferCop}
          imeiClear={r.imeiCheck?.status === "sin_reporte"}
        />

        <Card>
          <CardTitle>Lo que dijo el cliente</CardTitle>
          <dl>
            <Row label="Enciende">{yesNo(a.turnsOn)}</Row>
            <Row label="Pantalla">{screen[a.screen]}</Row>
            <Row label="Marco y tapa">{body[a.body]}</Row>
            <Row label="Batería">{a.batteryHealth !== undefined ? `${a.batteryHealth} %` : "No sabe"}</Row>
            <Row label="Face ID / huella">{yesNo(a.biometricsWork)}</Row>
            <Row label="Cámaras">{yesNo(a.camerasWork)}</Row>
            <Row label="Cuenta cerrada">{yesNo(a.accountRemoved)}</Row>
            {a.opened !== undefined && <Row label="Lo han abierto">{yesNo(a.opened)}</Row>}
            {a.repairs !== undefined && (
              <Row label="Reparaciones">{a.repairs.length ? a.repairs.map((x) => REPAIR[x]).join(", ") : "Ninguna"}</Row>
            )}
            {a.partWarnings !== undefined && (
              <Row label="Avisos de pieza no original">{a.partWarnings.length ? a.partWarnings.map((x) => REPAIR[x]).join(", ") : "Ninguno"}</Row>
            )}
            <Row label="Caja">{yesNo(a.hasBox)}</Row>
            <Row label="Cargador">{yesNo(a.hasCharger)}</Row>
          </dl>
          {r.adjustments.length > 0 && (
            <ul className="mt-2 space-y-1 border-t pt-2 text-[13px]">
              {r.adjustments.map((adj, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{adj.label}</span>
                  <span className="font-semibold tabular-nums">{adj.amountCop > 0 ? `+${formatCop(adj.amountCop)}` : `− ${formatCop(-adj.amountCop)}`}</span>
                </li>
              ))}
            </ul>
          )}
          {r.notes && <p className="mt-2 rounded-lg bg-secondary p-2.5 text-[13px]">“{r.notes}”</p>}
        </Card>

        <Card>
          <CardTitle>Cliente</CardTitle>
          <dl>
            <Row label="Nombre">{r.customer.name}</Row>
            <Row label="WhatsApp">{formatPhone(r.customer.whatsapp)}</Row>
            {r.pickupAddress && (
              <Row label="Recoger en">
                {r.pickupAddress.address}, {r.pickupAddress.city}
              </Row>
            )}
          </dl>
          <a
            href={waToCustomer(r.customer.whatsapp, `¡Hola ${r.customer.name.split(" ")[0]}! Te escribimos de Tienda Celu por tu retoma ${r.code}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-whatsapp text-sm font-bold text-whatsapp-foreground"
          >
            <MessageCircle className="size-4" aria-hidden /> Escribirle por WhatsApp
          </a>
        </Card>

        <Card>
          <CardTitle>Historial</CardTitle>
          <ol className="space-y-2.5">
            {[...r.statusHistory].reverse().map((h, idx) => (
              <li key={idx} className="border-l-2 border-primary/30 pl-3 text-[13.5px]">
                <p className="font-semibold">{tradeInStatusLabel[h.status]}</p>
                <p className="text-[12.5px] text-muted-foreground">{formatDateTime(h.at)}</p>
                {h.note && <p className="mt-0.5">{h.note}</p>}
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}
