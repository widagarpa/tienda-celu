"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Banknote, Check, CreditCard, Loader2, Lock, Repeat, Smartphone, Store } from "lucide-react";
import {
  CheckoutRequest,
  type CartItem,
  type CartQuote,
  type CheckoutResponse,
  type FulfillmentMethod,
  type PaymentMethod,
} from "@tienda-celu/contracts";
import { createOrderAction } from "@/app/checkout/actions";
import { Segmented } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import type { CheckoutStore } from "./checkout-flow";
import { cart } from "@/lib/cart";
import { departments } from "@/lib/colombia";
import { formatCop } from "@/lib/format";
import { enabledPaymentMethods, paymentLabel } from "@/lib/payment";
import { saveCustomer, useSavedCustomer } from "@/lib/saved-customer";
import { cn } from "@/lib/utils";

type Field =
  | "name"
  | "whatsapp"
  | "email"
  | "department"
  | "city"
  | "neighborhood"
  | "address"
  | "notes"
  | "paymentMethod"
  | "acceptsTerms";

/** Mensajes en español por campo (los de zod son genéricos y en inglés). */
const fieldMessage: Record<Field, string> = {
  name: "Escribe tu nombre completo.",
  whatsapp: "Escribe un celular colombiano de 10 dígitos (empieza por 3).",
  email: "Revisa el correo o déjalo vacío.",
  department: "Elige el departamento.",
  city: "Escribe la ciudad o municipio.",
  neighborhood: "Revisa el barrio.",
  address: "Escribe la dirección completa (calle, número, apto…).",
  notes: "La nota es muy larga (máximo 200 caracteres).",
  paymentMethod: "Elige cómo vas a pagar.",
  acceptsTerms: "Debes aceptar para continuar.",
};

/** Ruta del error en el contrato → campo del formulario. */
function fieldOf(path: PropertyKey[]): Field | null {
  const last = path.at(-1);
  if (path[0] === "items") return null;
  return typeof last === "string" && last in fieldMessage ? (last as Field) : null;
}

const paymentIcon: Record<PaymentMethod, typeof Banknote> = {
  contraentrega: Banknote,
  transferencia: Smartphone,
  wompi: CreditCard,
  mercadopago: CreditCard,
};

const paymentHint: Record<PaymentMethod, string> = {
  contraentrega: "Pagas en efectivo al recibir. Te confirmamos por WhatsApp antes de despachar.",
  transferencia: "Te damos los datos al terminar. Despachamos cuando llegue el comprobante.",
  wompi: "Tarjeta débito/crédito o PSE.",
  mercadopago: "Pago en línea con Mercado Pago.",
};

export function CheckoutForm({
  items,
  quote,
  refreshing,
  onDone,
  store,
  fulfillment,
  onFulfillmentChange,
  tradeInCode,
  onTradeInCodeChange,
}: {
  items: CartItem[];
  quote: CartQuote;
  refreshing: boolean;
  onDone: (r: CheckoutResponse) => void;
  store: CheckoutStore;
  fulfillment: FulfillmentMethod;
  onFulfillmentChange: (f: FulfillmentMethod) => void;
  tradeInCode: string;
  onTradeInCodeChange: (code: string) => void;
}) {
  const saved = useSavedCustomer();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [serverError, setServerError] = useState<{ message: string; stock: boolean } | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [submitting, startSubmit] = useTransition();
  const [codeDraft, setCodeDraft] = useState(tradeInCode);

  const blocked = quote.lines.some((l) => l.available === 0 || l.quantity > l.available);
  const pickup = fulfillment === "recoger_en_tienda" && store.pickupEnabled;
  // La retoma no se aplicó si hay código pero no hubo descuento (la API explica por qué en warnings).
  const tradeInProblem = tradeInCode && quote.discountCop === 0 ? quote.warnings.at(-1) : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    const fd = new FormData(e.currentTarget);
    const text = (k: string) => {
      const v = String(fd.get(k) ?? "").trim();
      return v === "" ? undefined : v;
    };

    const payload = {
      customer: { name: text("name"), whatsapp: text("whatsapp"), email: text("email") },
      // Con recoger en tienda se envía la dirección de la tienda (la API la usa igual: contrato 0.3.0).
      shipping: pickup
        ? { department: store.department || store.city, city: store.city, address: store.address }
        : {
            department: text("department"),
            city: text("city"),
            address: text("address"),
            neighborhood: text("neighborhood"),
            notes: text("notes"),
          },
      items,
      paymentMethod: method ?? undefined,
      fulfillmentMethod: pickup ? ("recoger_en_tienda" as const) : ("domicilio" as const),
      tradeInCode: tradeInCode || undefined,
      acceptsTerms: fd.get("acceptsTerms") === "on" ? true : undefined,
    };

    // Misma validación que el servidor (contrato compartido), para avisar al instante.
    const check = CheckoutRequest.safeParse(payload);
    if (!check.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const issue of check.error.issues) {
        const f = fieldOf(issue.path);
        if (f && !next[f]) next[f] = fieldMessage[f];
      }
      setErrors(next);
      const first = Object.keys(next)[0];
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setErrors({});

    startSubmit(async () => {
      const result = await createOrderAction(check.data);
      if (!result.ok) {
        setServerError({ message: result.error.message, stock: result.error.code === "OUT_OF_STOCK" });
        return;
      }
      if (fd.get("remember") === "on") {
        const c = check.data;
        // Si recogió en tienda, no se guarda la dirección de la tienda como la suya.
        const addr = pickup
          ? { department: saved?.department ?? "", city: saved?.city ?? "", neighborhood: saved?.neighborhood, address: saved?.address ?? "" }
          : { department: c.shipping.department, city: c.shipping.city, neighborhood: c.shipping.neighborhood, address: c.shipping.address };
        saveCustomer({ name: c.customer.name, whatsapp: c.customer.whatsapp, email: c.customer.email, ...addr });
      }
      cart.clear();
      onDone(result.data);
      window.scrollTo({ top: 0 });
    });
  }

  const clearError = (f: Field) => errors[f] && setErrors((e) => ({ ...e, [f]: undefined }));

  return (
    <form
      ref={formRef}
      key={saved ? "con-datos" : "vacio"} // se rellena cuando cargan los datos guardados
      method="post" // nunca datos personales en la URL, aunque falle JavaScript
      noValidate
      onSubmit={onSubmit}
      className="mt-4 grid gap-5 md:grid-cols-[1fr_340px] md:items-start"
    >
      <div className="space-y-5">
        {/* 1. Datos */}
        <Section step={1} title="Tus datos" subtitle="Te escribimos por WhatsApp para confirmar el pedido.">
          <TextField name="name" label="Nombre completo" autoComplete="name" defaultValue={saved?.name} error={errors.name} onInput={() => clearError("name")} />
          <TextField
            name="whatsapp"
            label="WhatsApp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="300 123 4567"
            defaultValue={saved?.whatsapp}
            error={errors.whatsapp}
            onInput={() => clearError("whatsapp")}
          />
          <TextField
            name="email"
            label="Correo"
            optional
            type="email"
            inputMode="email"
            autoComplete="email"
            defaultValue={saved?.email}
            error={errors.email}
            onInput={() => clearError("email")}
          />
        </Section>

        {/* 2. Entrega (WEB-21) */}
        <Section step={2} title={store.pickupEnabled ? "¿Cómo lo recibes?" : "¿A dónde lo enviamos?"}>
          {store.pickupEnabled && (
            <Segmented
              label="Forma de entrega"
              value={pickup ? "recoger_en_tienda" : "domicilio"}
              options={[
                { value: "domicilio", label: "Envío a domicilio" },
                { value: "recoger_en_tienda", label: "Recoger en tienda · gratis" },
              ]}
              onChange={(v) => onFulfillmentChange(v as FulfillmentMethod)}
            />
          )}
          {pickup && (
            <div className="flex gap-3 rounded-lg bg-accent p-3.5 text-accent-foreground">
              <Store className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div className="text-[13.5px]">
                <p className="font-bold">Recógelo en la tienda</p>
                <p>
                  {store.address}, {store.city}
                </p>
                <p className="text-[12.5px] opacity-80">{store.hours} · Te avisamos por WhatsApp cuando esté listo.</p>
              </div>
            </div>
          )}
          {/* Se oculta (sin borrar lo escrito) si recoge en tienda */}
          <div hidden={pickup} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="department">Departamento</Label>
              <select
                id="department"
                name="department"
                autoComplete="address-level1"
                defaultValue={saved?.department ?? ""}
                aria-invalid={!!errors.department}
                aria-describedby={errors.department ? "department-error" : undefined}
                onChange={() => clearError("department")}
                className={cn(inputClass, "appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9", selectArrow)}
              >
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
            <TextField name="city" label="Ciudad o municipio" autoComplete="address-level2" defaultValue={saved?.city} error={errors.city} onInput={() => clearError("city")} />
          </div>
          <TextField
            name="address"
            label="Dirección"
            autoComplete="street-address"
            placeholder="Calle 10 # 43-20, apto 301"
            defaultValue={saved?.address}
            error={errors.address}
            onInput={() => clearError("address")}
          />
          <TextField name="neighborhood" label="Barrio" optional defaultValue={saved?.neighborhood} error={errors.neighborhood} />
          <TextField name="notes" label="Indicaciones para la entrega" optional placeholder="Portería, horario, referencias…" error={errors.notes} />
          </div>
        </Section>

        {/* 3. Pago */}
        <Section step={3} title="¿Cómo vas a pagar?">
          <div role="radiogroup" aria-label="Medio de pago" aria-invalid={!!errors.paymentMethod} className="space-y-2">
            {enabledPaymentMethods.map((m) => {
              const Icon = paymentIcon[m];
              const on = method === m;
              return (
                <label
                  key={m}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3.5 transition-colors",
                    on ? "border-primary bg-accent ring-1 ring-primary" : "hover:border-primary/40",
                  )}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={m}
                    checked={on}
                    onChange={() => {
                      setMethod(m);
                      clearError("paymentMethod");
                    }}
                    className="sr-only"
                  />
                  <Icon className={cn("mt-0.5 size-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} aria-hidden />
                  <span className="flex-1">
                    <span className="block text-sm font-bold">{paymentLabel[m]}</span>
                    <span className="block text-[12.5px] text-muted-foreground">
                      {pickup && m === "contraentrega" ? "Pagas en efectivo cuando lo recojas en la tienda." : paymentHint[m]}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2",
                      on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
                    )}
                    aria-hidden
                  >
                    {on && <Check className="size-3" strokeWidth={4} />}
                  </span>
                </label>
              );
            })}
            <div className="flex items-start gap-3 rounded-lg border border-dashed p-3.5 text-muted-foreground">
              <CreditCard className="mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="text-sm">
                <span className="font-bold">Tarjeta o PSE</span> · muy pronto
              </span>
            </div>
          </div>
          <FieldError id="paymentMethod-error" message={errors.paymentMethod} />
        </Section>
      </div>

      {/* Resumen + confirmar */}
      <aside className="space-y-4 rounded-xl border bg-card p-4 md:sticky md:top-20" aria-label="Resumen del pedido">
        <p className="text-sm font-bold">Tu pedido</p>
        <ul className="space-y-2 text-[13px]">
          {quote.lines.map((l) => (
            <li key={l.variantId} className="flex justify-between gap-3">
              <span className="min-w-0">
                <span className="font-semibold">{l.quantity} ×</span> {l.productName}
                <span className="block text-xs text-muted-foreground">{l.variantLabel}</span>
              </span>
              <span className="font-semibold whitespace-nowrap">{formatCop(l.lineTotalCop)}</span>
            </li>
          ))}
        </ul>
        <dl className={cn("space-y-1.5 border-t pt-3 text-sm", refreshing && "opacity-60")}>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd className="font-semibold">{formatCop(quote.subtotalCop)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{pickup ? "Recoger en tienda" : "Envío"}</dt>
            <dd className="font-semibold">{quote.shippingCop === 0 ? "Gratis" : formatCop(quote.shippingCop)}</dd>
          </div>
          {quote.discountCop > 0 && (
            <div className="flex justify-between text-success">
              <dt>Retoma {tradeInCode}</dt>
              <dd className="font-semibold">−{formatCop(quote.discountCop)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t pt-2 text-base">
            <dt className="font-bold">Total</dt>
            <dd className="font-extrabold">{formatCop(quote.totalCop)}</dd>
          </div>
        </dl>

        {/* Código de retoma (WEB-21) */}
        {store.tradeInEnabled && (
          <div className="space-y-2 border-t pt-3">
            {tradeInCode && !tradeInProblem ? (
              <p className="flex items-center justify-between gap-2 text-[13px]">
                <span className="flex items-center gap-1.5 font-semibold text-success">
                  <Repeat className="size-4" aria-hidden /> Retoma {tradeInCode} aplicada
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onTradeInCodeChange("");
                    setCodeDraft("");
                  }}
                  className="text-xs font-semibold text-muted-foreground underline"
                >
                  Quitar
                </button>
              </p>
            ) : (
              <>
                <label htmlFor="tradein" className="block text-[13px] font-semibold">
                  ¿Tienes una retoma aprobada?
                </label>
                <div className="flex gap-2">
                  <input
                    id="tradein"
                    value={codeDraft}
                    onChange={(e) => setCodeDraft(e.target.value)}
                    placeholder="RT-XXXXXX"
                    autoCapitalize="characters"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 font-mono text-sm uppercase outline-none focus:border-primary"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-lg px-4"
                    onClick={() => {
                      const raw = codeDraft.toUpperCase().replace(/[^A-Z0-9]/g, "");
                      const body = raw.startsWith("RT") && raw.length === 8 ? raw.slice(2) : raw;
                      onTradeInCodeChange(body ? `RT-${body}` : "");
                    }}
                  >
                    Aplicar
                  </Button>
                </div>
                {tradeInProblem && <p className="text-[12.5px] font-semibold text-destructive">{tradeInProblem}</p>}
                <p className="text-[11.5px] text-muted-foreground">
                  Usa el mismo WhatsApp con el que pediste la retoma.{" "}
                  <Link href="/retoma" className="text-primary underline">
                    Calcular mi retoma
                  </Link>
                </p>
              </>
            )}
          </div>
        )}

        <label className="flex items-start gap-2.5 text-[12.5px] leading-snug">
          <input type="checkbox" name="acceptsTerms" className="mt-0.5 size-4 shrink-0 accent-primary" onChange={() => clearError("acceptsTerms")} />
          <span>
            Acepto las condiciones de compra y autorizo el tratamiento de mis datos para gestionar este pedido
            (Ley 1581 de 2012).
          </span>
        </label>
        <FieldError id="acceptsTerms-error" message={errors.acceptsTerms} />

        <label className="flex items-center gap-2.5 text-[12.5px] text-muted-foreground">
          <input type="checkbox" name="remember" defaultChecked className="size-4 shrink-0 accent-primary" />
          Recordar mis datos en este celular
        </label>

        {(serverError || blocked) && (
          <div className="flex gap-2 rounded-lg border border-sale/30 bg-sale/8 p-3 text-sm" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-sale" aria-hidden />
            <p>
              {serverError?.message ?? "Hay productos sin stock suficiente."}{" "}
              {(blocked || serverError?.stock) && (
                <Link href="/carrito" className="font-semibold text-primary underline">
                  Ir al carrito
                </Link>
              )}
            </p>
          </div>
        )}
        {Object.values(errors).some(Boolean) && (
          <p className="text-center text-xs font-semibold text-destructive" role="alert">
            Revisa los datos marcados en rojo.
          </p>
        )}

        <Button type="submit" disabled={submitting || blocked} className="h-12 w-full rounded-full text-[15px] font-bold">
          {submitting ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden /> Creando pedido…
            </>
          ) : (
            <>Confirmar pedido · {formatCop(quote.totalCop)}</>
          )}
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-muted-foreground">
          <Lock className="size-3" aria-hidden /> Tus datos solo se usan para este pedido.
        </p>
      </aside>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Piezas del formulario
// ---------------------------------------------------------------------------

const inputClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3.5 text-[15px] outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-3 focus:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/20";

const selectArrow =
  "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235b6b80' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]";

function Section({ step, title, subtitle, children }: { step: number; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-bold text-primary-foreground" aria-hidden>
          {step}
        </span>
        <div>
          <p className="text-base font-bold">{title}</p>
          {subtitle && <p className="text-[13px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function Label({ htmlFor, children, optional }: { htmlFor: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold">
      {children}
      {optional && <span className="font-normal text-muted-foreground"> (opcional)</span>}
    </label>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-[12.5px] font-semibold text-destructive">
      {message}
    </p>
  );
}

function TextField({
  name,
  label,
  optional,
  error,
  ...props
}: { name: Field; label: string; optional?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <Label htmlFor={name} optional={optional}>
        {label}
      </Label>
      <input
        id={name}
        name={name}
        aria-invalid={!!error}
        aria-describedby={error ? `${name}-error` : undefined}
        className={inputClass}
        {...props}
      />
      <FieldError id={`${name}-error`} message={error} />
    </div>
  );
}
