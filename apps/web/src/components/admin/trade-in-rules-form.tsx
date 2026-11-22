"use client";

import { useState } from "react";
import { DEFAULT_TRADE_IN_PRICING, type TradeInPricingRules, type TradeInSettings } from "@tienda-celu/contracts";
import { setTradeInSettingsAction } from "@/actions/admin";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

type Settings = TradeInSettings;

/** Un número editable con su etiqueta: "Rayones leves  [ 3 ] pts". */
function PointsInput({
  label,
  value,
  onChange,
  suffix = "pts",
  disabled,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  suffix?: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 border-b py-1.5 text-[14px] last:border-0">
      <span>{label}</span>
      <span className="flex shrink-0 items-center gap-1.5">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
          className="h-10 w-16 rounded-lg border border-input bg-background px-2 text-center text-[15px] font-semibold tabular-nums outline-none focus:border-primary disabled:opacity-70"
        />
        <span className="w-7 text-[12px] text-muted-foreground">{suffix}</span>
      </span>
    </label>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="text-[15px] font-bold">{title}</h2>
      {hint && <p className="mb-1 text-[12.5px] text-muted-foreground">{hint}</p>}
      <div>{children}</div>
    </section>
  );
}

export function TradeInRulesForm({
  settings,
  pricing,
  isDefault,
  canEdit,
}: {
  settings: Settings;
  pricing: TradeInPricingRules;
  isDefault: boolean;
  canEdit: boolean;
}) {
  const [r, setR] = useState<TradeInPricingRules>(pricing);
  const { run, pending, error, done } = useAdminAction();
  const set = <K extends keyof TradeInPricingRules>(k: K, v: TradeInPricingRules[K]) => setR((x) => ({ ...x, [k]: v }));
  const start = 100 - r.newPriceDiscountPct;
  const off = !canEdit;
  const badThresholds = r.rejectAtOrBelowPct >= r.buyAbovePct || r.buyAbovePct >= start;

  return (
    <form
      method="post"
      className="space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (badThresholds) return;
        run(() => setTradeInSettingsAction({ ...settings, pricing: r }), { success: "Reglas guardadas. La calculadora ya usa los valores nuevos." });
      }}
    >
      {isDefault && (
        <p className="rounded-lg bg-amber-100 p-3 text-[13px] text-amber-950 dark:bg-amber-500/15 dark:text-amber-100">
          Estos son los valores propuestos. Revísalos y guárdalos para que la calculadora los use.
        </p>
      )}

      {/* Escala visual */}
      <section className="rounded-xl border bg-card p-4">
        <h2 className="text-[15px] font-bold">Cómo se decide</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Partimos del precio del teléfono nuevo menos {r.newPriceDiscountPct} % (un equipo perfecto vale el {start} %). Cada respuesta resta
          puntos de ese porcentaje.
        </p>
        <div className="mt-3 flex h-8 overflow-hidden rounded-lg text-[11.5px] font-bold" aria-hidden>
          <div className="grid place-items-center bg-destructive/15 text-destructive" style={{ width: `${r.rejectAtOrBelowPct}%` }}>
            No
          </div>
          <div className="grid place-items-center bg-amber-200 text-amber-900 dark:bg-amber-500/25 dark:text-amber-100" style={{ width: `${Math.max(0, r.buyAbovePct - r.rejectAtOrBelowPct)}%` }}>
            Tienda
          </div>
          <div className="grid place-items-center bg-success/20 text-success" style={{ width: `${Math.max(0, start - r.buyAbovePct)}%` }}>
            Sí
          </div>
          <div className="flex-1 bg-muted" />
        </div>
        <ul className="mt-2 space-y-0.5 text-[12.5px]">
          <li>
            <b>{r.rejectAtOrBelowPct} % o menos:</b> no se compra.
          </li>
          <li>
            <b>
              Entre {r.rejectAtOrBelowPct} % y {r.buyAbovePct} %:
            </b>{" "}
            se revisa en la tienda.
          </li>
          <li>
            <b>Más de {r.buyAbovePct} %:</b> se compra (oferta en línea).
          </li>
        </ul>
        <div className="mt-2">
          <PointsInput label="Descuento sobre el precio nuevo" suffix="%" value={r.newPriceDiscountPct} onChange={(n) => set("newPriceDiscountPct", n)} disabled={off} />
          <PointsInput label="No se compra en o por debajo de" suffix="%" value={r.rejectAtOrBelowPct} onChange={(n) => set("rejectAtOrBelowPct", n)} disabled={off} />
          <PointsInput label="Se compra por encima de" suffix="%" value={r.buyAbovePct} onChange={(n) => set("buyAbovePct", n)} disabled={off} />
        </div>
        {badThresholds && (
          <p role="alert" className="mt-2 text-[12.5px] font-semibold text-destructive">
            Revisa los números: debe quedar “no se compra” &lt; “se compra” &lt; {start} %.
          </p>
        )}
      </section>

      <Group title="Pantalla">
        <PointsInput label="Rayones leves" value={r.screen.rayones_leves} onChange={(n) => set("screen", { ...r.screen, rayones_leves: n })} disabled={off} />
        <PointsInput label="Rayones marcados" value={r.screen.rayones_marcados} onChange={(n) => set("screen", { ...r.screen, rayones_marcados: n })} disabled={off} />
        <PointsInput label="Rota o con manchas" value={r.screen.rota} onChange={(n) => set("screen", { ...r.screen, rota: n })} disabled={off} />
      </Group>

      <Group title="Marco y tapa">
        <PointsInput label="Marcas leves" value={r.body.marcas_leves} onChange={(n) => set("body", { ...r.body, marcas_leves: n })} disabled={off} />
        <PointsInput label="Golpes" value={r.body.golpes} onChange={(n) => set("body", { ...r.body, golpes: n })} disabled={off} />
        <PointsInput label="Rota" value={r.body.rota} onChange={(n) => set("body", { ...r.body, rota: n })} disabled={off} />
      </Group>

      <Group title="Batería" hint="Se aplica el primer tramo que cumpla (de mayor a menor salud).">
        {[...r.battery]
          .sort((a, b) => b.minPct - a.minPct)
          .map((t) => (
            <PointsInput
              key={t.minPct}
              label={t.minPct === 0 ? "Menos que eso" : `${t.minPct} % o más`}
              value={t.points}
              onChange={(n) => set("battery", r.battery.map((x) => (x.minPct === t.minPct ? { ...x, points: n } : x)))}
              disabled={off}
            />
          ))}
        <PointsInput label="No sabe la salud" value={r.unknownBatteryPoints} onChange={(n) => set("unknownBatteryPoints", n)} disabled={off} />
      </Group>

      <Group title="Aperturas y reparaciones">
        <PointsInput label="Lo han abierto" value={r.openedPoints} onChange={(n) => set("openedPoints", n)} disabled={off} />
        <PointsInput label="Pantalla cambiada" value={r.repairPoints.pantalla} onChange={(n) => set("repairPoints", { ...r.repairPoints, pantalla: n })} disabled={off} />
        <PointsInput label="Batería cambiada" value={r.repairPoints.bateria} onChange={(n) => set("repairPoints", { ...r.repairPoints, bateria: n })} disabled={off} />
        <PointsInput label="Cámara cambiada" value={r.repairPoints.camara} onChange={(n) => set("repairPoints", { ...r.repairPoints, camara: n })} disabled={off} />
        <PointsInput label="Reparación de placa" value={r.repairPoints.placa} onChange={(n) => set("repairPoints", { ...r.repairPoints, placa: n })} disabled={off} />
        <PointsInput label="Otra reparación" value={r.repairPoints.otra} onChange={(n) => set("repairPoints", { ...r.repairPoints, otra: n })} disabled={off} />
      </Group>

      <Group title="Avisos del fabricante" hint="Pieza no original o desconocida (iPhone: Ajustes → General → Información).">
        <PointsInput label="Pantalla" value={r.partWarningPoints.pantalla} onChange={(n) => set("partWarningPoints", { ...r.partWarningPoints, pantalla: n })} disabled={off} />
        <PointsInput label="Batería" value={r.partWarningPoints.bateria} onChange={(n) => set("partWarningPoints", { ...r.partWarningPoints, bateria: n })} disabled={off} />
        <PointsInput label="Cámara" value={r.partWarningPoints.camara} onChange={(n) => set("partWarningPoints", { ...r.partWarningPoints, camara: n })} disabled={off} />
        <PointsInput label="Otra pieza" value={r.partWarningPoints.otra} onChange={(n) => set("partWarningPoints", { ...r.partWarningPoints, otra: n })} disabled={off} />
      </Group>

      <Group title="Funciones y accesorios">
        <PointsInput label="Face ID / huella no funciona" value={r.biometricsBrokenPoints} onChange={(n) => set("biometricsBrokenPoints", n)} disabled={off} />
        <PointsInput label="Alguna cámara no funciona" value={r.camerasBrokenPoints} onChange={(n) => set("camerasBrokenPoints", n)} disabled={off} />
        <PointsInput label="Sin caja" value={r.noBoxPoints} onChange={(n) => set("noBoxPoints", n)} disabled={off} />
        <PointsInput label="Sin cargador" value={r.noChargerPoints} onChange={(n) => set("noChargerPoints", n)} disabled={off} />
      </Group>

      <p className="text-[12.5px] text-muted-foreground">
        IMEI: el cliente lo escribe al pedir la retoma y lo revisas en IMEI Colombia desde la solicitud. Si tiene reporte, no se compra.
      </p>

      {canEdit && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 space-y-2 rounded-xl bg-background/95 py-2 backdrop-blur md:bottom-2">
          <FormMessage error={error} done={done} />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setR(DEFAULT_TRADE_IN_PRICING)}
              className={cn("h-12 flex-1 rounded-lg bg-secondary text-[14px] font-semibold hover:bg-accent")}
            >
              Valores propuestos
            </button>
            <SubmitButton pending={pending} disabled={badThresholds} className="flex-[2]">
              Guardar reglas
            </SubmitButton>
          </div>
        </div>
      )}
    </form>
  );
}
