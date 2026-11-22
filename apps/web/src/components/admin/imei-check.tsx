"use client";

import { useState } from "react";
import { Copy, CopyCheck, ExternalLink, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import type { ImeiCheckStatus } from "@tienda-celu/contracts";
import { updateTradeInAction } from "@/actions/admin";
import { formatDateTime } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";
import { FormMessage } from "./form-bits";
import { useAdminAction } from "./use-action";

const IMEI_COLOMBIA = "https://www.imeicolombia.com.co/";

const STATE: Record<ImeiCheckStatus, { label: string; icon: typeof ShieldCheck; tone: string }> = {
  pendiente: { label: "Sin revisar", icon: ShieldQuestion, tone: "bg-secondary text-foreground" },
  sin_reporte: { label: "Sin reporte", icon: ShieldCheck, tone: "bg-success/12 text-success" },
  reportado: { label: "Con reporte: no se compra", icon: ShieldAlert, tone: "bg-destructive/10 text-destructive" },
};

/**
 * Revisión del IMEI (contrato 0.6.0). IMEI Colombia no tiene API y pide verificación, así que
 * se consulta a mano: copiar, abrir el sitio, pegar y marcar el resultado aquí.
 */
export function ImeiCheck({
  code,
  imei,
  check,
  locked,
}: {
  code: string;
  imei?: string;
  check?: { status: ImeiCheckStatus; checkedAt?: string; checkedBy?: string };
  locked: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const { run, pending, error, done } = useAdminAction();
  const status = check?.status ?? "pendiente";
  const S = STATE[status];

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">IMEI</h2>
        <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold", S.tone)}>
          <S.icon className="size-4" aria-hidden /> {S.label}
        </span>
      </div>
      {!imei ? (
        <p className="text-[13.5px] text-muted-foreground">El cliente no escribió el IMEI. Pídeselo por WhatsApp (*#06#) antes de recibir el equipo.</p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-lg bg-secondary px-3 py-2.5 font-mono text-[15px] tracking-wider">{imei}</code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(imei).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary hover:bg-accent"
              aria-label="Copiar IMEI"
            >
              {copied ? <CopyCheck className="size-5 text-success" aria-hidden /> : <Copy className="size-5" aria-hidden />}
            </button>
          </div>
          <a
            href={IMEI_COLOMBIA}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border text-sm font-semibold text-primary hover:bg-accent"
          >
            Consultar en IMEI Colombia <ExternalLink className="size-4" aria-hidden />
          </a>
          {check?.checkedAt && (
            <p className="mt-2 text-[12px] text-muted-foreground">
              Revisado {formatDateTime(check.checkedAt)}
              {check.checkedBy ? ` por ${check.checkedBy}` : ""}
            </p>
          )}
          {!locked && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pending || status === "sin_reporte"}
                onClick={() => run(() => updateTradeInAction(code, { imeiCheck: "sin_reporte" }), { success: "Marcado: IMEI sin reporte." })}
                className="h-11 rounded-lg bg-success/12 text-sm font-bold text-success hover:bg-success/20 disabled:opacity-50"
              >
                Sin reporte
              </button>
              <button
                type="button"
                disabled={pending || status === "reportado"}
                onClick={() => {
                  if (!confirm("¿El IMEI tiene reporte? La retoma se rechaza y no se puede recibir el equipo.")) return;
                  run(() => updateTradeInAction(code, { imeiCheck: "reportado" }), { success: "Marcado con reporte: retoma rechazada." });
                }}
                className="h-11 rounded-lg bg-destructive/10 text-sm font-bold text-destructive hover:bg-destructive/20 disabled:opacity-50"
              >
                Tiene reporte
              </button>
            </div>
          )}
          <div className="mt-2">
            <FormMessage error={error} done={done} />
          </div>
        </>
      )}
    </section>
  );
}
