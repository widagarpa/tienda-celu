"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BatteryMedium, Check, Minus, Plus, ShoppingBag } from "lucide-react";
import type { Product, Variant } from "@tienda-celu/contracts";
import { Button, buttonVariants } from "@/components/ui/button";
import { cart } from "@/lib/cart";
import { discountPercent, formatCop } from "@/lib/format";
import { gradeInfo } from "@/lib/product-helpers";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { useSelectedVariant } from "./selected-variant";

/** Selector de variante + precio + cantidad + botones de compra (WEB-06). */
export function ProductPurchase({ product }: { product: Product }) {
  // La variante elegida la comparte con la galería (sus fotos propias).
  const [variantId, setVariantId] = useSelectedVariant();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const showBar = useScrolledPast(actions);

  const v = product.variants.find((x) => x.id === variantId) ?? product.variants[0]!;
  const off = discountPercent(v.priceCop, v.compareAtPriceCop);
  const maxQty = Math.min(v.stock, 20);

  function select(next: Variant) {
    setVariantId(next.id);
    setQty(1);
    setAdded(false);
  }

  function add() {
    cart.add(v.id, qty);
    setAdded(true);
  }

  const askText = `¡Hola! Me interesa ${product.name} (${v.label}) a ${formatCop(v.priceCop)}. ¿Está disponible?`;

  return (
    <div className="space-y-5">
      {/* Precio */}
      <div>
        <div className="flex items-baseline gap-2">
          <p className="text-3xl font-extrabold tracking-tight text-price">{formatCop(v.priceCop)}</p>
          {off && (
            <span className="rounded-full bg-sale px-2 py-0.5 text-xs font-bold text-sale-foreground">-{off}%</span>
          )}
        </div>
        {v.compareAtPriceCop && (
          <p className="text-sm text-muted-foreground">
            Antes <span className="line-through">{formatCop(v.compareAtPriceCop)}</span>
          </p>
        )}
        <StockLine stock={v.stock} />
      </div>

      {/* Variantes */}
      {product.variants.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Elige una opción</legend>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((opt) => {
              const on = opt.id === v.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => select(opt)}
                  className={cn(
                    "min-h-11 rounded-lg border px-3.5 py-2 text-left text-[13px] font-semibold transition-colors",
                    on ? "border-primary bg-accent text-accent-foreground ring-1 ring-primary" : "bg-card hover:border-primary/40",
                    opt.stock === 0 && "text-muted-foreground line-through decoration-1",
                  )}
                >
                  {opt.label}
                  <span className="block text-[11.5px] font-medium text-muted-foreground no-underline">
                    {opt.stock === 0 ? "Agotado" : formatCop(opt.priceCop)}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Estado del usado */}
      {v.condition.type === "reacondicionado" ? (
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold">Usado · Grado {v.condition.grade}</p>
            <span className="rounded-full bg-success/12 px-2.5 py-0.5 text-[11px] font-bold text-success">Revisado</span>
          </div>
          <p className="text-[13px] text-muted-foreground">{gradeInfo[v.condition.grade]}</p>
          <BatteryBar value={v.condition.batteryHealth} />
        </div>
      ) : product.category === "celulares" ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-success">
          {/* Sin "sellado": algunos nuevos son "Activado" o "Caja abierta" (lo dice la variante). */}
          <Check className="size-4" aria-hidden /> Nuevo, con garantía de marca
        </p>
      ) : null}

      {/* Cantidad + acciones */}
      <div ref={actions} className="space-y-3">
        {maxQty > 1 && (
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold">Cantidad</span>
            <div className="flex items-center rounded-full border bg-card">
              <button
                type="button"
                aria-label="Menos"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="grid size-10 place-items-center rounded-full disabled:opacity-40"
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <span className="w-8 text-center text-sm font-bold tabular-nums" aria-live="polite">
                {qty}
              </span>
              <button
                type="button"
                aria-label="Más"
                disabled={qty >= maxQty}
                onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                className="grid size-10 place-items-center rounded-full disabled:opacity-40"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        )}

        {added ? (
          <div className="flex gap-2">
            <Link href="/carrito" className={buttonVariants({ className: "h-12 flex-1 rounded-full text-[15px] font-bold" })}>
              <ShoppingBag className="size-5" aria-hidden /> Ver carrito
            </Link>
            <Button variant="outline" className="h-12 rounded-full px-5 font-semibold" onClick={() => setAdded(false)}>
              Seguir
            </Button>
          </div>
        ) : (
          <Button
            // Naranja de marca con letra de 19px en negrita: se lee bien (texto grande, contraste 3:1).
            className="h-12 w-full rounded-full bg-cta text-[19px] font-bold text-cta-foreground hover:bg-cta/90"
            disabled={v.stock === 0}
            onClick={add}
          >
            <ShoppingBag className="size-5" aria-hidden />
            {v.stock === 0 ? "Agotado" : "Agregar al carrito"}
          </Button>
        )}
        {added && (
          <p className="text-center text-sm font-semibold text-success" role="status">
            ✓ Agregado al carrito
          </p>
        )}

        <a
          href={whatsappLink(askText)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-whatsapp text-[15px] font-bold text-foreground transition-colors hover:bg-whatsapp/10"
        >
          Preguntar por WhatsApp
        </a>
      </div>

      {/* Celular: al bajar a la descripción, precio y botón quedan a mano, encima del menú inferior */}
      {v.stock > 0 && (
        <div
          aria-hidden={!showBar}
          inert={!showBar}
          className={cn(
            "glass fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center gap-2 rounded-[1.75rem] py-2 pr-2 pl-4 transition-[translate,opacity] duration-200 md:hidden",
            !showBar && "pointer-events-none translate-y-4 opacity-0",
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] text-muted-foreground">{v.label}</p>
            <p className="text-[17px] leading-tight font-extrabold whitespace-nowrap text-price">{formatCop(v.priceCop * qty)}</p>
          </div>
          {added ? (
            <Link href="/carrito" className={buttonVariants({ className: "h-11 rounded-full px-5 text-[15px] font-bold" })}>
              <ShoppingBag className="size-5" aria-hidden /> Ver carrito
            </Link>
          ) : (
            <Button className="h-11 shrink-0 rounded-full bg-cta px-4 text-[19px] font-bold text-cta-foreground hover:bg-cta/90" onClick={add}>
              Agregar al carrito
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * true cuando el bloque ya quedó arriba, fuera de la pantalla, y aún no se llega al final de la página
 * (ahí la barra taparía los enlaces del pie).
 */
function useScrolledPast(ref: React.RefObject<HTMLElement | null>) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const nearEnd = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 240;
        setPast(el.getBoundingClientRect().bottom < 0 && !nearEnd);
      });
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
  return past;
}

function StockLine({ stock }: { stock: number }) {
  if (stock === 0) return <p className="mt-1 text-sm font-semibold text-destructive">Agotado</p>;
  if (stock <= 3)
    return (
      <p className="mt-1 text-sm font-semibold text-sale">
        {stock === 1 ? "¡Última unidad!" : `Solo quedan ${stock}`}
      </p>
    );
  return <p className="mt-1 text-sm font-semibold text-success">Disponible</p>;
}

function BatteryBar({ value }: { value: number }) {
  const tone = value >= 85 ? "bg-success" : value >= 75 ? "bg-chart-3" : "bg-sale";
  return (
    <div>
      <div className="flex items-center justify-between text-[13px]">
        <span className="flex items-center gap-1.5 font-semibold">
          <BatteryMedium className="size-4" aria-hidden /> Salud de la batería
        </span>
        <span className="font-bold tabular-nums">{value} %</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Salud de la batería">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
