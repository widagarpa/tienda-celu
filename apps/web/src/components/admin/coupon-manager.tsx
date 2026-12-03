"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { AdminCoupon, CouponStatus } from "@tienda-celu/contracts";
import { createCouponAction, updateCouponAction } from "@/actions/admin";
import { Label, TextField, selectClass } from "@/components/form/fields";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton, intField, textField } from "./form-bits";
import { StatusPill } from "./ui";
import { useAdminAction } from "./use-action";

const STATUS: Record<CouponStatus, { label: string; tone: "ok" | "info" | "warn" | "neutral" }> = {
  vigente: { label: "Vigente", tone: "ok" },
  programado: { label: "Programado", tone: "info" },
  vencido: { label: "Vencido", tone: "warn" },
  agotado: { label: "Agotado", tone: "warn" },
  inactivo: { label: "Inactivo", tone: "neutral" },
};

// Fechas del formulario: día completo en hora de Colombia (desde las 00:00, hasta las 23:59).
const toIso = (day: string | undefined, end: boolean) =>
  day ? new Date(`${day}T${end ? "23:59:59" : "00:00:00"}-05:00`).toISOString() : undefined;
const toDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) : "");
const showDay = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", year: "numeric" });

const discount = (c: AdminCoupon) => (c.type === "porcentaje" ? `${c.value}%` : formatCop(c.value));

/** (0.16.0) Lista de cupones: crear, editar reglas y desactivar. El código no se cambia. */
export function CouponManager({ coupons }: { coupons: AdminCoupon[] }) {
  const [adding, setAdding] = useState(coupons.length === 0);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {adding ? (
        <div className="rounded-xl border bg-card p-3.5">
          <p className="mb-2 text-[15px] font-bold">Nuevo cupón</p>
          <CouponForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed text-sm font-semibold text-primary hover:bg-accent"
        >
          <Plus className="size-4" aria-hidden /> Crear cupón
        </button>
      )}

      {coupons.map((c) => (
        <article key={c.id} className={cn("rounded-xl border bg-card", c.status !== "vigente" && "opacity-80")}>
          <button
            type="button"
            onClick={() => setOpen(open === c.id ? null : c.id)}
            aria-expanded={open === c.id}
            className="flex w-full items-center gap-3 p-3.5 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-mono font-bold">{c.code}</span>
              <span className="block text-[13px]">
                {discount(c)} de descuento{c.minSubtotalCop ? ` · compra mínima ${formatCop(c.minSubtotalCop)}` : ""}
              </span>
              <span className="block text-[12px] text-muted-foreground">
                Usado {c.usedCount}
                {c.maxUses ? ` de ${c.maxUses}` : ""} {c.usedCount === 1 ? "vez" : "veces"}
                {c.endsAt ? ` · hasta ${showDay(c.endsAt)}` : ""}
              </span>
            </span>
            <StatusPill tone={STATUS[c.status].tone}>{STATUS[c.status].label}</StatusPill>
          </button>
          {open === c.id && (
            <div className="border-t p-3.5">
              <CouponForm coupon={c} />
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function CouponForm({ coupon, onDone }: { coupon?: AdminCoupon; onDone?: () => void }) {
  const save = useAdminAction();
  const toggle = useAdminAction();
  const [type, setType] = useState(coupon?.type ?? "porcentaje");
  const id = coupon?.id ?? "nuevo";
  // Al editar, un campo vacío quita el límite o la fecha (null); al crear, simplemente no se manda.
  const empty = coupon ? null : undefined;

  return (
    <div className="space-y-3">
      <form
        method="post"
        className="space-y-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.currentTarget);
          const rules = {
            type,
            value: intField(fd, "value"),
            description: textField(fd, "description") ?? empty,
            startsAt: toIso(textField(fd, "startsAt"), false) ?? empty,
            endsAt: toIso(textField(fd, "endsAt"), true) ?? empty,
            minSubtotalCop: intField(fd, "minSubtotalCop") ?? empty,
            maxUses: intField(fd, "maxUses") ?? empty,
            maxUsesPerWhatsapp: intField(fd, "maxUsesPerWhatsapp") ?? empty,
          };
          if (coupon) save.run(() => updateCouponAction(coupon.id, rules), { success: "Guardado." });
          else save.run(() => createCouponAction({ ...rules, code: fd.get("code") }), { onOk: onDone });
        }}
      >
        {!coupon && (
          <TextField name="code" id={`code-${id}`} label="Código" required minLength={3} maxLength={20} placeholder="BIENVENIDA" autoComplete="off" className="font-mono uppercase" />
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor={`type-${id}`}>Tipo</Label>
            <select id={`type-${id}`} value={type} onChange={(e) => setType(e.target.value as typeof type)} className={selectClass}>
              <option value="porcentaje">Porcentaje (%)</option>
              <option value="monto">Valor fijo ($)</option>
            </select>
          </div>
          <TextField
            name="value"
            id={`value-${id}`}
            label={type === "porcentaje" ? "Descuento (%)" : "Descuento ($)"}
            required
            inputMode="numeric"
            defaultValue={coupon?.value}
            placeholder={type === "porcentaje" ? "10" : "20.000"}
          />
        </div>
        <TextField name="description" id={`description-${id}`} label="Nota interna" optional maxLength={120} defaultValue={coupon?.description} placeholder="Campaña Instagram diciembre" />
        <div className="grid grid-cols-2 gap-3">
          <TextField name="startsAt" id={`startsAt-${id}`} label="Desde" optional type="date" defaultValue={toDay(coupon?.startsAt)} />
          <TextField name="endsAt" id={`endsAt-${id}`} label="Hasta" optional type="date" defaultValue={toDay(coupon?.endsAt)} />
        </div>
        <TextField name="minSubtotalCop" id={`minSubtotalCop-${id}`} label="Compra mínima ($)" optional inputMode="numeric" defaultValue={coupon?.minSubtotalCop} placeholder="Sin mínimo" />
        <div className="grid grid-cols-2 gap-3">
          <TextField name="maxUses" id={`maxUses-${id}`} label="Usos en total" optional inputMode="numeric" defaultValue={coupon?.maxUses} placeholder="Sin límite" />
          <TextField name="maxUsesPerWhatsapp" id={`maxUsesPerWhatsapp-${id}`} label="Usos por cliente" optional inputMode="numeric" defaultValue={coupon?.maxUsesPerWhatsapp} placeholder="Sin límite" />
        </div>
        <p className="text-[12px] text-muted-foreground">
          “Usos por cliente” se cuenta por número de WhatsApp: evita que una persona lo use muchas veces. El envío no se descuenta.
        </p>
        <FormMessage error={save.error} done={save.done} />
        <div className="flex gap-2">
          {onDone && (
            <button type="button" onClick={onDone} className="h-12 flex-1 rounded-lg bg-secondary text-[15px] font-semibold hover:bg-accent">
              Cancelar
            </button>
          )}
          <SubmitButton pending={save.pending} variant={coupon ? "secondary" : "primary"} className="h-11 flex-[2]">
            {coupon ? "Guardar cambios" : "Crear cupón"}
          </SubmitButton>
        </div>
      </form>

      {coupon && (
        <div className="space-y-2 border-t pt-3">
          <button
            type="button"
            disabled={toggle.pending}
            onClick={() => toggle.run(() => updateCouponAction(coupon.id, { isActive: !coupon.isActive }))}
            className={cn(
              "h-11 w-full rounded-lg text-sm font-semibold",
              coupon.isActive ? "bg-destructive/10 text-destructive hover:bg-destructive/20" : "bg-primary text-primary-foreground",
            )}
          >
            {coupon.isActive ? "Desactivar (deja de servir al instante)" : "Activar"}
          </button>
          <FormMessage error={toggle.error} />
        </div>
      )}
    </div>
  );
}
