import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, Info } from "lucide-react";
import type { TradeInStatus } from "@tienda-celu/contracts";
import { TradeInDecision } from "@/components/tradein/trade-in-decision";
import { getTradeIn } from "@/lib/api";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Estado de tu retoma", robots: { index: false } };

const STATUS_LABEL: Record<TradeInStatus, { label: string; tone: string }> = {
  recibida: { label: "Recibida", tone: "bg-accent text-accent-foreground" },
  en_revision: { label: "En revisión", tone: "bg-accent text-accent-foreground" },
  oferta_enviada: { label: "Tienes una oferta", tone: "bg-primary text-primary-foreground" },
  aceptada: { label: "Aceptada", tone: "bg-success text-success-foreground" },
  rechazada: { label: "Rechazada", tone: "bg-muted text-muted-foreground" },
  completada: { label: "Completada", tone: "bg-success text-success-foreground" },
  cancelada: { label: "Cancelada", tone: "bg-muted text-muted-foreground" },
};

const dateFmt = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

/** WEB-20: seguimiento de la retoma por código RT-XXXXXX, sin datos personales. */
export default function TradeInStatusPage({ params }: PageProps<"/retoma/[code]">) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-3 sm:pt-6">
      <Link
        href="/retoma"
        className="-ml-2 inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted-foreground hover:bg-accent"
      >
        <ChevronLeft className="size-4" aria-hidden /> Retoma
      </Link>
      <Suspense fallback={<div className="mt-3 h-72 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Buscando tu retoma" />}>
        {params.then(({ code }) => (
          <TradeInStatusView code={decodeURIComponent(code).toUpperCase()} />
        ))}
      </Suspense>
    </div>
  );
}

async function TradeInStatusView({ code }: { code: string }) {
  const r = /^RT-[A-Z0-9]{6}$/.test(code) ? await getTradeIn(code) : null;
  if (!r) {
    return (
      <div className="mt-3 rounded-xl border border-dashed bg-card p-5">
        <p className="font-bold">No encontramos la retoma {code}</p>
        <p className="mt-1 text-sm text-muted-foreground">Revisa el código (RT- y 6 letras o números) o escríbenos por WhatsApp.</p>
      </div>
    );
  }
  const s = STATUS_LABEL[r.status];
  return (
    <div className="mt-3 space-y-4">
      <div>
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Retoma</p>
        <h1 className="font-mono text-2xl font-extrabold tracking-widest">{r.code}</h1>
        <p className="text-sm text-muted-foreground">
          {r.device.name} {r.device.storageGb} GB · {r.valuationMode === "en_linea" ? "valoración por fotos" : "valoración en la tienda"}
        </p>
      </div>

      <div className="space-y-3 rounded-xl border bg-card p-4">
        <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-bold", s.tone)}>{s.label}</span>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Estimado</dt>
            <dd className="font-semibold">
              {formatCop(r.minEstimateCop)} – {formatCop(r.estimateCop)}
            </dd>
          </div>
          {r.finalOfferCop !== undefined && (
            <div className="flex justify-between text-base">
              <dt className="font-bold">Oferta final</dt>
              <dd className="font-extrabold text-primary">{formatCop(r.finalOfferCop)}</dd>
            </div>
          )}
        </dl>
        <p className="flex gap-2 text-[13px]">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          {r.nextSteps}
        </p>
      </div>

      {r.status === "oferta_enviada" && r.finalOfferCop !== undefined && <TradeInDecision code={r.code} offerCop={r.finalOfferCop} />}

      {r.status === "aceptada" && (
        <Link href="/carrito" className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-[15px] font-bold text-primary-foreground">
          Usar {r.code} en mi compra
        </Link>
      )}

      <ol className="space-y-2 rounded-xl border bg-card p-4 text-[13px]" aria-label="Historial">
        {r.statusHistory.map((h, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>
              <span className="font-semibold">{STATUS_LABEL[h.status].label}</span>
              {h.note && <span className="block text-muted-foreground">{h.note}</span>}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">{dateFmt.format(new Date(h.at))}</span>
          </li>
        ))}
      </ol>

      <a
        href={whatsappLink(`¡Hola! Quiero saber cómo va mi retoma ${r.code}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 w-full items-center justify-center rounded-full border-2 border-whatsapp text-[15px] font-bold"
      >
        Preguntar por WhatsApp
      </a>
    </div>
  );
}
