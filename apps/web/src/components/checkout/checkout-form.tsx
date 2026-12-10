"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Banknote, Check, CreditCard, Loader2, Lock, Repeat, Smartphone, Store, TicketPercent, Truck } from "lucide-react";
import type { CartItem, CartQuote, CheckoutResponse, FulfillmentMethod, PaymentMethod, ShippingZoneId } from "@tienda-celu/contracts";
import { createOrderAction } from "@/actions/checkout";
import { CheckoutSuggestions } from "@/components/cart/cart-suggestions";
import { FieldError, Segmented, TextField } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import type { CheckoutStore } from "./checkout-flow";
import { cart } from "@/lib/cart";
import { clearCheckoutDraft, draftFields, readCheckoutDraft, updateCheckoutDraft, type DraftField } from "@/lib/checkout-draft";
import { formatCop } from "@/lib/format";
import { loadContracts, loadedContracts, preloadContracts, type Contracts } from "@/lib/lazy-contracts";
import { paymentLabel } from "@/lib/payment";
import { saveCustomer, useSavedCustomer } from "@/lib/saved-customer";
import { DELIVERY_TIME, ORDER_HOLD_HOURS } from "@/lib/site";
import { cn } from "@/lib/utils";

type Field =
  | "name"
  | "whatsapp"
  | "email"
  | "zone"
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
  zone: "Elige la zona de entrega.",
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
  transferencia: `Te damos los datos al terminar. Tienes ${ORDER_HOLD_HOURS.transferencia} horas para enviar el comprobante; despachamos cuando llegue.`,
  wompi: "Tarjeta débito o crédito, PSE, Nequi o Bancolombia. Pagas en la página segura de Wompi.",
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
  couponCode,
  onCouponCodeChange,
  zone,
  onZoneChange,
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
  couponCode: string;
  onCouponCodeChange: (code: string) => void;
  zone: ShippingZoneId | undefined;
  onZoneChange: (zone: ShippingZoneId) => void;
}) {
  const saved = useSavedCustomer();
  // El formulario aparece después de la cotización (solo en el navegador), así que el borrador
  // se puede leer al montar sin diferencias con el HTML del servidor. Se lee una sola vez.
  const [draft] = useState(readCheckoutDraft);
  // Lo que ya escribió en esta pestaña manda; si no, los datos recordados de compras anteriores.
  const prefill: Partial<Record<DraftField, string>> = draft.fields ?? { ...(saved ?? {}) };
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [serverError, setServerError] = useState<{ message: string; stock: boolean } | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(() =>
    draft.paymentMethod && store.paymentMethods.includes(draft.paymentMethod) ? draft.paymentMethod : null,
  );
  const [submitting, startSubmit] = useTransition();
  // Va camino a Wompi: el botón sigue bloqueado mientras carga la otra página (evita un segundo pedido).
  const [leaving, setLeaving] = useState(false);
  const [codeDraft, setCodeDraft] = useState(tradeInCode);
  const [codeError, setCodeError] = useState<string | null>(null);

  const blocked = quote.lines.some((l) => l.available === 0 || l.quantity > l.available);
  const pickup = fulfillment === "recoger_en_tienda" && store.pickupEnabled;
  const hasZones = store.shippingZones.length > 0;
  const zoneInfo = store.shippingZones.find((z) => z.id === zone);
  // La retoma no se aplicó si hay código pero no hubo descuento (la API explica por qué en warnings).
  // Mientras llega la cotización nueva no se juzga con la anterior.
  // (0.16.0) discountCop suma cupón + retoma: la retoma es lo que queda sin el cupón.
  const couponDiscount = quote.coupon?.discountCop ?? 0;
  const tradeInDiscount = quote.discountCop - couponDiscount;
  const tradeInProblem =
    tradeInCode && !refreshing && tradeInDiscount === 0
      ? (quote.warnings.filter((w) => w !== quote.couponError).at(-1) ?? "No pudimos aplicar esa retoma.")
      : undefined;
  const couponProblem = couponCode && !refreshing && !quote.coupon ? (quote.couponError ?? "No pudimos aplicar ese cupón.") : undefined;

  // La validación (zod) llega aparte, cuando el navegador está libre: no frena la carga del checkout.
  useEffect(() => preloadContracts(), []);

  /** Guarda el borrador con cada cambio (los radios ya traen su valor nuevo en el evento). */
  function persistDraft() {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    const fields: Partial<Record<DraftField, string>> = {};
    for (const k of draftFields) fields[k] = String(fd.get(k) ?? "");
    const m = fd.get("paymentMethod");
    updateCheckoutDraft({
      fields,
      paymentMethod: typeof m === "string" && m ? (m as PaymentMethod) : undefined,
      remember: fd.get("remember") === "on",
    });
  }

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
            // (0.18.0) Solo domicilios locales: la zona fija el precio; la ciudad es el nombre de la zona.
            department: "Risaralda",
            city: zoneInfo?.name ?? store.city,
            zone,
            address: text("address"),
            neighborhood: text("neighborhood"),
            notes: text("notes"),
          },
      items,
      paymentMethod: method ?? undefined,
      fulfillmentMethod: pickup ? ("recoger_en_tienda" as const) : ("domicilio" as const),
      tradeInCode: tradeInCode || undefined,
      couponCode: couponCode || undefined,
      acceptsTerms: fd.get("acceptsTerms") === "on" ? true : undefined,
    };

    // La zona es opcional en el contrato (la API la deduce de la ciudad), pero aquí se elige siempre.
    if (!pickup && hasZones && !zone) {
      setErrors({ zone: fieldMessage.zone });
      document.getElementById("zone")?.scrollIntoView({ block: "center" });
      return;
    }

    const contracts = loadedContracts();
    if (contracts) return validateAndSend(contracts, payload, fd);
    // Casi nunca: la validación aún no llegó (señal muy lenta). Se espera y se sigue.
    startSubmit(async () => {
      try {
        validateAndSend(await loadContracts(), payload, fd);
      } catch {
        setServerError({ message: "Se cortó la conexión. Revisa tus datos móviles o el wifi e inténtalo de nuevo.", stock: false });
      }
    });
  }

  function validateAndSend(contracts: Contracts, payload: unknown, fd: FormData) {
    // Misma validación que el servidor (contrato compartido), para avisar al instante.
    const check = contracts.CheckoutRequest.safeParse(payload);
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
          : { department: c.shipping.department, city: c.shipping.city, neighborhood: c.shipping.neighborhood, address: c.shipping.address, zone: c.shipping.zone };
        saveCustomer({ name: c.customer.name, whatsapp: c.customer.whatsapp, email: c.customer.email, ...addr });
      }
      clearCheckoutDraft();
      cart.clear();
      if (result.data.payment.method === "wompi") {
        // Wompi devuelve al cliente a /pedido/<código>?id=<transacción> (API-11).
        setLeaving(true);
        window.location.assign(result.data.payment.redirectUrl);
        return;
      }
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
      onChange={persistDraft}
      className="mt-4 grid gap-5 md:grid-cols-[1fr_340px] md:items-start"
    >
      <div className="space-y-5">
        {/* 1. Datos */}
        <Section step={1} title="Tus datos" subtitle="Te escribimos por WhatsApp para confirmar el pedido.">
          <TextField name="name" label="Nombre completo" autoComplete="name" defaultValue={prefill.name} error={errors.name} onInput={() => clearError("name")} />
          <TextField
            name="whatsapp"
            label="WhatsApp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="300 123 4567"
            defaultValue={prefill.whatsapp}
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
            defaultValue={prefill.email}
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
              hint={tradeInCode ? "Con retoma, entregas tu equipo y recibes el nuevo en la tienda." : undefined}
              options={[
                ...(tradeInCode ? [] : [{ value: "domicilio" as const, label: "Envío a domicilio" }]),
                { value: "recoger_en_tienda" as const, label: "Recoger en tienda · gratis" },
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
                <p className="text-[12.5px] opacity-80">{store.hours ? `${store.hours} · ` : ""}Te avisamos por WhatsApp cuando esté listo.</p>
              </div>
            </div>
          )}
          {/* Se oculta (sin borrar lo escrito) si recoge en tienda */}
          <div hidden={pickup} className="space-y-3">
          {/* Plazo de entrega antes de terminar la compra (Ley 2439 de 2024): los mismos tiempos de /envios. */}
          <p className="flex gap-2 rounded-lg bg-secondary p-3 text-[13px] text-secondary-foreground">
            <Truck className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <strong>Domicilios solo en Pereira y alrededores</strong>, {DELIVERY_TIME.local}. Cuenta desde que confirmamos tu pedido.
            </span>
          </p>
          {hasZones && (
            <div id="zone">
              <Segmented
                label="Zona de entrega"
                hint="El precio del domicilio depende de la zona."
                value={zone}
                options={store.shippingZones.map((z) => ({ value: z.id, label: `${z.name} · ${formatCop(z.priceCop)}` }))}
                onChange={(z) => {
                  onZoneChange(z);
                  clearError("zone");
                }}
              />
              <FieldError id="zone-error" message={errors.zone} />
            </div>
          )}
          <TextField
            name="address"
            label="Dirección"
            autoComplete="street-address"
            placeholder="Calle 10 # 43-20, apto 301"
            defaultValue={prefill.address}
            error={errors.address}
            onInput={() => clearError("address")}
          />
          <TextField name="neighborhood" label="Barrio" optional defaultValue={prefill.neighborhood} error={errors.neighborhood} />
          <TextField
            name="notes"
            label="Indicaciones para la entrega"
            optional
            placeholder="Portería, horario, referencias…"
            defaultValue={prefill.notes}
            error={errors.notes}
          />
          </div>
        </Section>

        {/* 3. Pago */}
        <Section step={3} title="¿Cómo vas a pagar?">
          <div role="radiogroup" aria-label="Medio de pago" aria-invalid={!!errors.paymentMethod} className="space-y-2">
            {store.paymentMethods.map((m) => {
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
            {!store.paymentMethods.includes("wompi") && (
              <div className="flex items-start gap-3 rounded-lg border border-dashed p-3.5 text-muted-foreground">
                <CreditCard className="mt-0.5 size-5 shrink-0" aria-hidden />
                <span className="text-sm">
                  <span className="font-bold">Tarjeta o PSE</span> · muy pronto
                </span>
              </div>
            )}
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
        <CheckoutSuggestions variantIds={items.map((i) => i.variantId)} />
        <dl className={cn("space-y-1.5 border-t pt-3 text-sm", refreshing && "opacity-60")}>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd className="font-semibold">{formatCop(quote.subtotalCop)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{pickup ? "Recoger en tienda" : "Envío"}</dt>
            <dd className="font-semibold">{quote.shippingCop === 0 ? "Gratis" : formatCop(quote.shippingCop)}</dd>
          </div>
          {quote.coupon && couponDiscount > 0 && (
            <div className="flex justify-between text-success">
              <dt>Cupón {quote.coupon.code}</dt>
              <dd className="font-semibold">−{formatCop(couponDiscount)}</dd>
            </div>
          )}
          {tradeInDiscount > 0 && (
            <div className="flex justify-between text-success">
              <dt>Retoma {tradeInCode}</dt>
              <dd className="font-semibold">−{formatCop(tradeInDiscount)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t pt-2 text-base">
            <dt className="font-bold">Total</dt>
            <dd className="font-extrabold">{formatCop(quote.totalCop)}</dd>
          </div>
        </dl>

        <CouponField code={couponCode} applied={!!quote.coupon} refreshing={refreshing} problem={couponProblem} onChange={onCouponCodeChange} />

        {/* Código de retoma (WEB-21) */}
        {store.tradeInEnabled && (
          <div className="space-y-2 border-t pt-3">
            {tradeInCode && !tradeInProblem ? (
              <p className="flex items-center justify-between gap-2 text-[13px]">
                {refreshing ? (
                  <span className="text-muted-foreground">Aplicando retoma {tradeInCode}…</span>
                ) : (
                  <span className="flex items-center gap-1.5 font-semibold text-success">
                    <Repeat className="size-4" aria-hidden /> Retoma {tradeInCode} aplicada
                  </span>
                )}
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
                    onChange={(e) => {
                      setCodeDraft(e.target.value);
                      setCodeError(null);
                    }}
                    placeholder="RT-XXXXXX"
                    autoCapitalize="characters"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 font-mono text-sm uppercase outline-none focus:border-primary"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-lg px-4"
                    onClick={() => {
                      const code = parseTradeInCode(codeDraft);
                      if (code === "") return onTradeInCodeChange("");
                      if (!code) return setCodeError("El código es RT- y 6 letras o números, ej. RT-A5WEAV.");
                      setCodeError(null);
                      setCodeDraft(code);
                      onTradeInCodeChange(code);
                    }}
                  >
                    Aplicar
                  </Button>
                </div>
                {(codeError ?? tradeInProblem) && (
                  <p role="alert" className="text-[12.5px] font-semibold text-destructive">
                    {codeError ?? tradeInProblem}
                  </p>
                )}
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
            Acepto los{" "}
            <Link href="/terminos" target="_blank" className="font-semibold text-primary underline">
              términos y condiciones
            </Link>{" "}
            y autorizo el{" "}
            <Link href="/privacidad" target="_blank" className="font-semibold text-primary underline">
              tratamiento de mis datos
            </Link>{" "}
            para gestionar este pedido (Ley 1581 de 2012).
          </span>
        </label>
        <FieldError id="acceptsTerms-error" message={errors.acceptsTerms} />

        <label className="flex items-center gap-2.5 text-[12.5px] text-muted-foreground">
          <input type="checkbox" name="remember" defaultChecked={draft.remember ?? true} className="size-4 shrink-0 accent-primary" />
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

        <Button type="submit" disabled={submitting || leaving || blocked} className="h-12 w-full rounded-full text-[15px] font-bold">
          {submitting || leaving ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden /> {leaving ? "Abriendo el pago…" : "Creando pedido…"}
            </>
          ) : method === "wompi" ? (
            <>Ir a pagar · {formatCop(quote.totalCop)}</>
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

/**
 * Saca el código de retoma de lo que pegue el cliente ("rt a5weav", "A5WEAV", o el mensaje de
 * WhatsApp completo). "" si está vacío; null si no tiene forma de código.
 */
function parseTradeInCode(input: string): string | null {
  const up = input.toUpperCase();
  if (up.trim() === "") return "";
  const inText = up.match(/\bRT[-\s]?([A-Z0-9]{6})\b/);
  if (inText) return `RT-${inText[1]}`;
  const raw = up.replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{6}$/.test(raw) ? `RT-${raw}` : null;
}

/** (0.16.0) Campo de cupón: el servidor decide si aplica y explica por qué no (couponError). */
function CouponField({
  code,
  applied,
  refreshing,
  problem,
  onChange,
}: {
  code: string;
  applied: boolean;
  refreshing: boolean;
  problem?: string;
  onChange: (code: string) => void;
}) {
  const [draft, setDraft] = useState(code);
  const [error, setError] = useState<string | null>(null);
  if (code && !problem)
    return (
      <p className="flex items-center justify-between gap-2 border-t pt-3 text-[13px]">
        {refreshing || !applied ? (
          <span className="text-muted-foreground">Aplicando cupón {code}…</span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold text-success">
            <TicketPercent className="size-4" aria-hidden /> Cupón {code} aplicado
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            onChange("");
            setDraft("");
          }}
          className="text-xs font-semibold text-muted-foreground underline"
        >
          Quitar
        </button>
      </p>
    );
  return (
    <div className="space-y-2 border-t pt-3">
      <label htmlFor="coupon" className="block text-[13px] font-semibold">
        ¿Tienes un cupón?
      </label>
      <div className="flex gap-2">
        <input
          id="coupon"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          placeholder="BIENVENIDA"
          autoCapitalize="characters"
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 font-mono text-sm uppercase outline-none focus:border-primary"
        />
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-lg px-4"
          onClick={() => {
            const next = draft.trim().toUpperCase();
            if (!next) return onChange("");
            if (!/^[A-Z0-9_-]{3,20}$/.test(next)) return setError("El cupón lleva de 3 a 20 letras o números, sin espacios.");
            setError(null);
            setDraft(next);
            onChange(next);
          }}
        >
          Aplicar
        </Button>
      </div>
      {(error ?? problem) && (
        <p role="alert" className="text-[12.5px] font-semibold text-destructive">
          {error ?? problem}
        </p>
      )}
    </div>
  );
}
