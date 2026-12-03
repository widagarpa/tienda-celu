"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Check, Copy, CopyCheck, Loader2, MapPin, Store, Truck } from "lucide-react";
import type {
  TradeInAnswers,
  TradeInCreateResponse,
  TradeInHandover,
  TradeInQuote,
  TradeInValuationMode,
} from "@tienda-celu/contracts";
import { createTradeInAction, quoteTradeInAction } from "@/actions/tradein";
import { FieldError, Label, Segmented, TextField, inputClass, selectClass } from "@/components/form/fields";
import { Button, buttonVariants } from "@/components/ui/button";
import { departments } from "@/lib/colombia";
import { formatCop } from "@/lib/format";
import { loadContracts, loadedContracts, preloadContracts, type Contracts } from "@/lib/lazy-contracts";
import { useSavedCustomer } from "@/lib/saved-customer";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

export type TradeInModelOption = {
  phoneModelId: string;
  name: string;
  brand: string;
  storages: { storageGb: number; maxValueCop: number }[];
};
/** Celular de la tienda que se puede llevar. La lista llega ordenada por marca y se agrupa por marca. */
export type TargetPhone = { variantId: string; brand: string; label: string; priceCop: number };
type StoreBits = { address: string; city: string; hours: string };

/** Celulares por marca, en el orden en que llegan (con cientos de opciones, la lista se recorre por marca). */
function groupByBrand(targets: TargetPhone[]): [string, TargetPhone[]][] {
  const byBrand = new Map<string, TargetPhone[]>();
  for (const t of targets) byBrand.set(t.brand, [...(byBrand.get(t.brand) ?? []), t]);
  return [...byBrand];
}

const yesNo = [
  { value: "si", label: "Sí" },
  { value: "no", label: "No" },
] as const;
type YesNo = (typeof yesNo)[number]["value"];
const yn = (b: boolean | undefined): YesNo | undefined => (b === undefined ? undefined : b ? "si" : "no");

const DEFAULT_ANSWERS: TradeInAnswers = {
  turnsOn: true,
  screen: "perfecta",
  body: "perfecto",
  batteryHealth: undefined,
  biometricsWork: true,
  camerasWork: true,
  accountRemoved: true,
  hasBox: true,
  hasCharger: true,
  opened: false,
  repairs: [],
  partWarnings: [],
};

/** Opciones con "Ninguna" que excluye a las demás (reparaciones, avisos). */
function MultiChips<T extends string>({
  label,
  hint,
  none,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  none: string;
  value: T[];
  options: { value: T; label: string }[];
  onChange: (v: T[]) => void;
}) {
  const chip = (on: boolean) =>
    cn(
      "min-h-10 rounded-full px-4 text-[13px] font-semibold transition-colors",
      on ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent",
    );
  return (
    <div role="group" aria-label={label}>
      <p className="text-[13.5px] font-semibold">{label}</p>
      {hint && <p className="text-[12px] text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" aria-pressed={value.length === 0} onClick={() => onChange([])} className={chip(value.length === 0)}>
          {none}
        </button>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}
              className={chip(on)}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const VERDICT_UI = {
  comprable: { label: "¡Lo recibimos!", tone: "bg-success/12 text-success" },
  revision_en_tienda: { label: "Se valora en la tienda", tone: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" },
  no_comprable: { label: "No lo podemos recibir", tone: "bg-destructive/10 text-destructive" },
} as const;

/** WEB-20: calculadora de retoma + formulario de solicitud + confirmación. */
export function TradeInFlow({ models, targets, store }: { models: TradeInModelOption[]; targets: TargetPhone[]; store: StoreBits }) {
  const [modelId, setModelId] = useState<string | null>(null);
  const [storageGb, setStorageGb] = useState<number | null>(null);
  const [answers, setAnswers] = useState<TradeInAnswers>(DEFAULT_ANSWERS);
  const [targetVariantId, setTargetVariantId] = useState<string>("");
  const [quote, setQuote] = useState<TradeInQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, startQuote] = useTransition();
  const [showForm, setShowForm] = useState(false);
  const [done, setDone] = useState<TradeInCreateResponse | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const model = models.find((m) => m.phoneModelId === modelId);
  const brands = [...new Set(models.map((m) => m.brand))];

  // Recalcular cada vez que cambia algo (con una pequeña espera para no llamar en cada tecla).
  useEffect(() => {
    if (!modelId || !storageGb) return;
    let cancelled = false;
    const t = setTimeout(() => {
      startQuote(async () => {
        const r = await quoteTradeInAction({
          phoneModelId: modelId,
          storageGb,
          answers,
          targetVariantId: targetVariantId || undefined,
        });
        if (cancelled) return;
        if (r.ok) {
          setQuote(r.data);
          setQuoteError(null);
        } else {
          setQuote(null);
          setQuoteError(r.error.message);
        }
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [modelId, storageGb, answers, targetVariantId]);

  const set = <K extends keyof TradeInAnswers>(k: K, v: TradeInAnswers[K]) => setAnswers((a) => ({ ...a, [k]: v }));

  if (done) return <TradeInDone result={done} />;

  return (
    <div className="grid gap-5 pb-20 md:grid-cols-[1fr_340px] md:items-start md:pb-0">
      {/* Celular: el valor siempre a la vista mientras responde (el panel completo queda abajo) */}
      {quote && !showForm && (
        <button
          type="button"
          onClick={() => document.getElementById("valor-retoma")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          className="glass fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-[1.75rem] py-2.5 pr-2.5 pl-4 text-left md:hidden"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold text-muted-foreground">Tu {quote.device.name} vale aprox.</span>
            <span className={cn("block text-base font-extrabold", quoting && "opacity-60")}>
              {quote.estimateCop > 0 ? `${formatCop(quote.minEstimateCop)} – ${formatCop(quote.estimateCop)}` : "Se valora en la tienda"}
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-primary px-4 py-2 text-[13px] font-bold text-primary-foreground">Ver detalle</span>
        </button>
      )}
      <div className="space-y-5">
        {/* 1. Celular */}
        <Section step={1} title="¿Qué celular tienes?">
          {brands.map((brand) => (
            <div key={brand}>
              <p className="mb-1.5 text-[12px] font-bold text-muted-foreground">{brand}</p>
              <div className="flex flex-wrap gap-2">
                {models
                  .filter((m) => m.brand === brand)
                  .map((m) => {
                    const on = m.phoneModelId === modelId;
                    return (
                      <button
                        key={m.phoneModelId}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setModelId(m.phoneModelId);
                          setStorageGb(m.storages.length === 1 ? m.storages[0]!.storageGb : null);
                          setQuote(null);
                        }}
                        className={cn(
                          "min-h-10 rounded-full px-4 text-[13.5px] font-semibold transition-colors",
                          on ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent",
                        )}
                      >
                        {m.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          {model && (
            <div>
              <p className="mb-1.5 text-[13.5px] font-semibold">Capacidad</p>
              <div className="flex flex-wrap gap-2">
                {model.storages.map((s) => {
                  const on = s.storageGb === storageGb;
                  return (
                    <button
                      key={s.storageGb}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setStorageGb(s.storageGb)}
                      className={cn(
                        "min-h-11 rounded-lg border px-4 text-left text-[13.5px] font-semibold transition-colors",
                        on ? "border-primary bg-accent text-accent-foreground ring-1 ring-primary" : "bg-card hover:border-primary/40",
                      )}
                    >
                      {s.storageGb} GB
                      <span className="block text-[11.5px] font-medium text-muted-foreground">hasta {formatCop(s.maxValueCop)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <p className="text-[12.5px] text-muted-foreground">
            ¿No está tu modelo? Escríbenos por WhatsApp y te decimos si lo recibimos.
          </p>
        </Section>

        {/* 2. Estado */}
        <Section step={2} title="¿Cómo está?" subtitle="Responde con sinceridad: lo revisamos antes de la oferta final.">
          <Segmented
            label="¿Enciende y funciona normal?"
            value={yn(answers.turnsOn)}
            options={[...yesNo]}
            onChange={(v) => set("turnsOn", v === "si")}
          />
          <Segmented
            label="Pantalla"
            value={answers.screen}
            options={[
              { value: "perfecta", label: "Perfecta" },
              { value: "rayones_leves", label: "Rayones leves" },
              { value: "rayones_marcados", label: "Rayones marcados" },
              { value: "rota", label: "Rota o con manchas" },
            ]}
            onChange={(v) => set("screen", v)}
          />
          <Segmented
            label="Marco y tapa trasera"
            value={answers.body}
            options={[
              { value: "perfecto", label: "Perfectos" },
              { value: "marcas_leves", label: "Marcas leves" },
              { value: "golpes", label: "Golpes" },
              { value: "rota", label: "Rota" },
            ]}
            onChange={(v) => set("body", v)}
          />
          <div>
            <Label htmlFor="battery" optional>
              Salud de la batería (%)
            </Label>
            <p className="mb-1.5 -mt-1 text-[12px] text-muted-foreground">
              iPhone: Ajustes → Batería → Estado. Si no sabes, déjalo vacío.
            </p>
            <input
              id="battery"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              placeholder="Ej. 87"
              value={answers.batteryHealth ?? ""}
              onChange={(e) => {
                const n = e.target.value === "" ? undefined : Math.max(0, Math.min(100, Math.round(Number(e.target.value))));
                set("batteryHealth", Number.isFinite(n) ? n : undefined);
              }}
              className={cn(inputClass, "max-w-36")}
            />
          </div>
          <Segmented
            label="¿Lo han abierto alguna vez?"
            hint="Por ejemplo, para cambiarle una pieza o revisarlo un técnico."
            value={yn(answers.opened)}
            options={[...yesNo]}
            onChange={(v) => set("opened", v === "si")}
          />
          <MultiChips
            label="¿Le han hecho reparaciones?"
            none="Ninguna"
            value={answers.repairs ?? []}
            options={[
              { value: "pantalla", label: "Pantalla" },
              { value: "bateria", label: "Batería" },
              { value: "camara", label: "Cámara" },
              { value: "placa", label: "Placa" },
              { value: "otra", label: "Otra" },
            ]}
            onChange={(v) => set("repairs", v)}
          />
          <MultiChips
            label="¿El celular muestra algún aviso de pieza no original?"
            hint="iPhone: Ajustes → General → Información (abajo dice “Pieza desconocida” o “no original”). En Android, a veces en Batería o Pantalla."
            none="Ningún aviso"
            value={answers.partWarnings ?? []}
            options={[
              { value: "pantalla", label: "Pantalla" },
              { value: "bateria", label: "Batería" },
              { value: "camara", label: "Cámara" },
              { value: "otra", label: "Otra pieza" },
            ]}
            onChange={(v) => set("partWarnings", v)}
          />
          <Segmented label="¿Face ID o huella funcionan?" value={yn(answers.biometricsWork)} options={[...yesNo]} onChange={(v) => set("biometricsWork", v === "si")} />
          <Segmented label="¿Todas las cámaras funcionan?" value={yn(answers.camerasWork)} options={[...yesNo]} onChange={(v) => set("camerasWork", v === "si")} />
          <Segmented
            label="¿Cerraste iCloud o la cuenta de Google y lo restableciste?"
            hint="Es requisito para recibirlo. Si no sabes cómo, lo hacemos contigo en la tienda."
            value={yn(answers.accountRemoved)}
            options={[
              { value: "si", label: "Sí" },
              { value: "no", label: "Todavía no" },
            ]}
            onChange={(v) => set("accountRemoved", v === "si")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Segmented label="¿Tienes la caja?" value={yn(answers.hasBox)} options={[...yesNo]} onChange={(v) => set("hasBox", v === "si")} />
            <Segmented label="¿Tienes el cargador?" value={yn(answers.hasCharger)} options={[...yesNo]} onChange={(v) => set("hasCharger", v === "si")} />
          </div>
        </Section>

        {/* 3. Solicitud */}
        {showForm && quote && (
          <div ref={formRef}>
            <TradeInForm
              quote={quote}
              store={store}
              payload={{ phoneModelId: modelId!, storageGb: storageGb!, answers, targetVariantId: targetVariantId || undefined }}
              onDone={(r) => {
                setDone(r);
                window.scrollTo({ top: 0 });
              }}
            />
          </div>
        )}
      </div>

      {/* Resultado */}
      <aside
        id="valor-retoma"
        className="scroll-mt-20 space-y-4 rounded-xl border bg-card p-4 md:sticky md:top-20"
        aria-live="polite"
        aria-label="Valor estimado"
      >
        {!modelId || !storageGb ? (
          <p className="text-sm text-muted-foreground">Elige tu celular y su capacidad para ver cuánto vale.</p>
        ) : quoteError ? (
          <p className="text-sm font-semibold text-destructive">{quoteError}</p>
        ) : !quote ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Calculando…
          </p>
        ) : (
          <div className={cn("space-y-4", quoting && "opacity-60 transition-opacity")}>
            <div>
              {quote.verdict && (
                <span className={cn("mb-2 inline-flex h-7 items-center rounded-full px-3 text-[12.5px] font-bold", VERDICT_UI[quote.verdict].tone)}>
                  {VERDICT_UI[quote.verdict].label}
                </span>
              )}
              <p className="text-xs font-semibold text-muted-foreground">
                Tu {quote.device.name} {quote.device.storageGb} GB vale aprox.
              </p>
              {quote.verdict === "no_comprable" ? (
                <p className="text-lg font-extrabold">No aplica para retoma</p>
              ) : quote.estimateCop > 0 ? (
                <p className="text-2xl font-extrabold tracking-tight">
                  {formatCop(quote.minEstimateCop)} – {formatCop(quote.estimateCop)}
                </p>
              ) : (
                <p className="text-lg font-extrabold">Lo valoramos en la tienda</p>
              )}
            </div>

            {quote.adjustments.length > 0 && (
              <ul className="space-y-1 border-t pt-3 text-[12.5px]">
                {quote.newPriceCop !== undefined && (
                  <li className="flex justify-between text-muted-foreground">
                    <span>Precio de uno nuevo</span>
                    <span>{formatCop(quote.newPriceCop)}</span>
                  </li>
                )}
                <li className="flex justify-between text-muted-foreground">
                  <span>Valor en perfecto estado</span>
                  <span>{formatCop(quote.baseValueCop)}</span>
                </li>
                {quote.adjustments.map((a) => (
                  <li key={a.label} className="flex justify-between gap-2">
                    <span>{a.label}</span>
                    <span className="font-semibold whitespace-nowrap text-sale">−{formatCop(Math.abs(a.amountCop))}</span>
                  </li>
                ))}
              </ul>
            )}

            {!quote.acceptedOnline && quote.reason && (
              <p className="flex gap-2 rounded-lg bg-sale/8 p-3 text-[12.5px]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-sale" aria-hidden />
                {quote.reason}
              </p>
            )}

            {targets.length > 0 && (
              <div className="border-t pt-3">
                <Label htmlFor="target" optional>
                  ¿Qué celular te quieres llevar?
                </Label>
                <select id="target" value={targetVariantId} onChange={(e) => setTargetVariantId(e.target.value)} className={selectClass}>
                  <option value="">Solo quiero saber cuánto vale</option>
                  {groupByBrand(targets).map(([brand, phones]) => (
                    <optgroup key={brand} label={brand}>
                      {phones.map((t) => (
                        <option key={t.variantId} value={t.variantId}>
                          {t.label} — {formatCop(t.priceCop)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {quote.target && (
                  <p className="mt-2 rounded-lg bg-accent p-3 text-[13px] text-accent-foreground">
                    Pagarías entre <b>{formatCop(quote.target.differenceCop)}</b> y{" "}
                    <b>{formatCop(quote.target.maxDifferenceCop)}</b> por el {quote.target.productName}.
                  </p>
                )}
              </div>
            )}

            <p className="text-[11.5px] leading-snug text-muted-foreground">{quote.disclaimer}</p>

            {quote.verdict === "no_comprable" ? (
              <a
                href={whatsappLink(`¡Hola! Quiero saber si me reciben mi ${quote.device.name} ${quote.device.storageGb} GB en retoma.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-12 w-full items-center justify-center rounded-full bg-whatsapp text-[15px] font-bold text-whatsapp-foreground"
              >
                Preguntar por WhatsApp
              </a>
            ) : !showForm && (
              <Button
                className="h-12 w-full rounded-full text-[15px] font-bold"
                onClick={() => {
                  setShowForm(true);
                  setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                }}
              >
                Quiero hacer la retoma <ArrowRight className="size-4" aria-hidden />
              </Button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Formulario de solicitud
// ---------------------------------------------------------------------------

type Field = "name" | "whatsapp" | "department" | "city" | "address" | "imei" | "acceptsTerms" | "preferredDate";
const fieldMessage: Record<Field, string> = {
  name: "Escribe tu nombre completo.",
  whatsapp: "Escribe un celular colombiano de 10 dígitos (empieza por 3).",
  department: "Elige el departamento.",
  city: "Escribe la ciudad o municipio.",
  address: "Escribe la dirección completa.",
  imei: "Escribe el IMEI de 15 dígitos (márcalo con *#06#).",
  acceptsTerms: "Debes aceptar para continuar.",
  preferredDate: "Revisa la fecha.",
};

function TradeInForm({
  quote,
  store,
  payload,
  onDone,
}: {
  quote: TradeInQuote;
  store: StoreBits;
  payload: { phoneModelId: string; storageGb: number; answers: TradeInAnswers; targetVariantId?: string };
  onDone: (r: TradeInCreateResponse) => void;
}) {
  const saved = useSavedCustomer();
  const [mode, setMode] = useState<TradeInValuationMode>(quote.acceptedOnline ? "en_linea" : "en_tienda");
  const [handover, setHandover] = useState<TradeInHandover>("en_tienda");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  // Fecha de hoy en Colombia (toISOString daría la de UTC: después de las 7 p. m. ya sería "mañana").
  const today = useMemo(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()), []);
  const effectiveMode = quote.acceptedOnline ? mode : "en_tienda";

  // La validación (zod) llega aparte, cuando el navegador está libre: no frena la carga de la página.
  useEffect(() => preloadContracts(), []);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    const fd = new FormData(e.currentTarget);
    const text = (k: string) => {
      const v = String(fd.get(k) ?? "").trim();
      return v === "" ? undefined : v;
    };
    const body = {
      ...payload,
      customer: { name: text("name"), whatsapp: text("whatsapp") },
      valuationMode: effectiveMode,
      handover,
      pickupAddress:
        handover === "domicilio"
          ? { department: text("department"), city: text("city"), address: text("address"), neighborhood: text("neighborhood") }
          : undefined,
      preferredDate: text("preferredDate"),
      preferredTimeSlot: (text("slot") as "manana" | "tarde" | undefined) ?? undefined,
      imei: text("imei")?.replace(/\D/g, ""),
      notes: text("notes"),
      acceptsTerms: fd.get("acceptsTerms") === "on" ? true : undefined,
    };
    const contracts = loadedContracts();
    if (contracts) return validateAndSend(contracts, body);
    // Casi nunca: la validación aún no llegó (señal muy lenta). Se espera y se sigue.
    startSend(async () => {
      try {
        validateAndSend(await loadContracts(), body);
      } catch {
        setServerError("Se cortó la conexión. Revisa tus datos móviles o el wifi e inténtalo de nuevo.");
      }
    });
  }

  function validateAndSend({ TradeInCreateRequest, isValidImei }: Contracts, body: unknown) {
    const check = TradeInCreateRequest.safeParse(body);
    if (!check.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const i of check.error.issues) {
        const last = i.path.at(-1);
        if (typeof last === "string" && last in fieldMessage && !next[last as Field]) next[last as Field] = fieldMessage[last as Field];
        if (i.path[0] === "pickupAddress" && i.path.length === 1) next.address = fieldMessage.address;
      }
      setErrors(next);
      const first = Object.keys(next)[0];
      if (first) document.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    // El IMEI es obligatorio: con él revisamos en IMEI Colombia que no tenga reporte de robo o pérdida.
    if (!check.data.imei || !isValidImei(check.data.imei)) {
      setErrors({ imei: check.data.imei ? "Ese IMEI no es válido. Márcalo con *#06# y cópialo completo." : fieldMessage.imei });
      document.querySelector<HTMLElement>('[name="imei"]')?.focus();
      return;
    }
    setErrors({});
    startSend(async () => {
      const r = await createTradeInAction(check.data);
      if (r.ok) onDone(r.data);
      else setServerError(r.error.message);
    });
  }

  return (
    <form method="post" noValidate onSubmit={onSubmit} key={saved ? "con-datos" : "vacio"}>
      <Section step={3} title="Tu solicitud" subtitle="Te escribimos por WhatsApp para coordinar.">
        <TextField name="name" label="Nombre completo" autoComplete="name" defaultValue={saved?.name} error={errors.name} />
        <TextField
          name="whatsapp"
          label="WhatsApp"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="300 123 4567"
          defaultValue={saved?.whatsapp}
          error={errors.whatsapp}
        />

        <Segmented
          label="¿Cómo lo valoramos?"
          value={effectiveMode}
          options={
            quote.acceptedOnline
              ? [
                  { value: "en_linea", label: "Fotos por WhatsApp" },
                  { value: "en_tienda", label: "En la tienda" },
                ]
              : [{ value: "en_tienda", label: "En la tienda" }]
          }
          onChange={setMode}
        />

        <Segmented
          label="¿Cómo nos entregas el equipo?"
          value={handover}
          options={[
            { value: "en_tienda", label: "Lo llevo a la tienda" },
            { value: "domicilio", label: "Recójanlo en mi casa" },
          ]}
          onChange={setHandover}
        />
        {handover === "en_tienda" ? (
          <p className="flex gap-2 rounded-lg bg-secondary p-3 text-[13px]">
            <Store className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>
              {store.address}, {store.city} · {store.hours}
            </span>
          </p>
        ) : (
          <div className="space-y-3 rounded-lg bg-secondary/60 p-3">
            <p className="flex items-center gap-2 text-[13px] font-semibold">
              <Truck className="size-4 text-primary" aria-hidden /> ¿Dónde lo recogemos?
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="department">Departamento</Label>
                <select id="department" name="department" defaultValue={saved?.department ?? ""} aria-invalid={!!errors.department} className={selectClass}>
                  <option value="" disabled>
                    Elige…
                  </option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <FieldError id="department-error" message={errors.department} />
              </div>
              <TextField name="city" label="Ciudad o municipio" defaultValue={saved?.city} error={errors.city} />
            </div>
            <TextField name="address" label="Dirección" defaultValue={saved?.address} placeholder="Calle 10 # 43-20, apto 301" error={errors.address} />
            <TextField name="neighborhood" label="Barrio" optional defaultValue={saved?.neighborhood} />
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <TextField name="preferredDate" label="Día que te sirve" optional type="date" min={today} error={errors.preferredDate} />
          <div>
            <Label htmlFor="slot" optional>
              Horario
            </Label>
            <select id="slot" name="slot" defaultValue="" className={selectClass}>
              <option value="">Cualquiera</option>
              <option value="manana">Mañana</option>
              <option value="tarde">Tarde</option>
            </select>
          </div>
        </div>
        <TextField
          name="imei"
          label="IMEI (para revisar que no tenga reporte)"
          inputMode="numeric"
          maxLength={20}
          placeholder="Marca *#06# para verlo"
          error={errors.imei}
        />
        <TextField name="notes" label="Algo más que debamos saber" optional placeholder="Ej. tiene la pantalla cambiada" />

        <label className="flex items-start gap-2.5 text-[12.5px] leading-snug">
          <input type="checkbox" name="acceptsTerms" className="mt-0.5 size-4 shrink-0 accent-primary" />
          <span>
            Entiendo que el valor es estimado y la oferta final se da al revisar el equipo (
            <Link href="/terminos#retoma" target="_blank" className="font-semibold text-primary underline">
              condiciones de la retoma
            </Link>
            ). Autorizo el{" "}
            <Link href="/privacidad" target="_blank" className="font-semibold text-primary underline">
              tratamiento de mis datos
            </Link>{" "}
            para esta retoma (Ley 1581 de 2012).
          </span>
        </label>
        <FieldError id="acceptsTerms-error" message={errors.acceptsTerms} />

        {serverError && (
          <p className="flex gap-2 rounded-lg border border-sale/30 bg-sale/8 p-3 text-sm" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-sale" aria-hidden />
            {serverError}
          </p>
        )}
        {Object.values(errors).some(Boolean) && (
          <p className="text-center text-xs font-semibold text-destructive" role="alert">
            Revisa los datos marcados en rojo.
          </p>
        )}
        <Button type="submit" disabled={sending} className="h-12 w-full rounded-full text-[15px] font-bold">
          {sending ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden /> Enviando…
            </>
          ) : (
            "Enviar solicitud de retoma"
          )}
        </Button>
      </Section>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Confirmación
// ---------------------------------------------------------------------------

function TradeInDone({ result }: { result: TradeInCreateResponse }) {
  const { request, whatsappUrl } = result;
  const [copied, setCopied] = useState(false);
  return (
    <div className="mx-auto max-w-lg space-y-5 pb-6" aria-live="polite">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-success text-success-foreground">
          <Check className="size-8" strokeWidth={3} aria-hidden />
        </span>
        <h2 className="text-2xl font-extrabold">¡Solicitud recibida!</h2>
        <p className="text-sm text-muted-foreground">
          {request.device.name} {request.device.storageGb} GB · estimado {formatCop(request.minEstimateCop)} –{" "}
          {formatCop(request.estimateCop)}
        </p>
      </div>
      <div className="rounded-xl border bg-card p-4 text-center">
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Código de tu retoma</p>
        <div className="mt-1 flex items-center justify-center gap-2">
          <p className="font-mono text-3xl font-extrabold tracking-widest">{request.code}</p>
          <button
            type="button"
            aria-label="Copiar código"
            onClick={() => navigator.clipboard.writeText(request.code).then(() => setCopied(true), () => {})}
            className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            {copied ? <CopyCheck className="size-5 text-success" aria-hidden /> : <Copy className="size-5" aria-hidden />}
          </button>
        </div>
        <Link href={`/retoma/${request.code}`} className="mt-1 inline-block text-xs font-semibold text-primary underline underline-offset-2">
          Ver el estado de mi retoma
        </Link>
      </div>
      <div className="flex gap-2 rounded-xl border bg-card p-4 text-sm">
        <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>{request.nextSteps}</p>
      </div>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 w-full items-center justify-center rounded-full bg-whatsapp text-[15px] font-bold text-whatsapp-foreground"
      >
        {request.valuationMode === "en_linea" ? "Enviar fotos por WhatsApp" : "Coordinar por WhatsApp"}
      </a>
      <Link href="/" className={buttonVariants({ variant: "outline", className: "h-11 w-full rounded-full" })}>
        Seguir mirando celulares
      </Link>
    </div>
  );
}

function Section({ step, title, subtitle, children }: { step: number; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-bold text-primary-foreground" aria-hidden>
          {step}
        </span>
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          {subtitle && <p className="text-[13px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
