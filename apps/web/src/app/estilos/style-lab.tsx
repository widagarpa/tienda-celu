"use client";

import { useState, type CSSProperties } from "react";
import {
  BatteryCharging,
  Gamepad2,
  Headphones,
  House,
  Layers,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  SmartphoneNfc,
  Truck,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Category, ProductSummary } from "@tienda-cel/contracts";
import { discountPercent, formatCop } from "@/lib/format";
import { isCompatible } from "@/lib/compat";
import type { Direction } from "./directions";

export type DemoProduct = ProductSummary & {
  conditionText: string | null;
  phoneModelId: string | null;
  compatibleModelIds: string[];
};

type DemoModel = { id: string; name: string; brand: string };

const categoryMeta: Record<Category, { label: string; icon: LucideIcon }> = {
  celulares: { label: "Celulares", icon: Smartphone },
  forros: { label: "Forros", icon: SmartphoneNfc },
  vidrios: { label: "Vidrios", icon: Layers },
  cargadores: { label: "Cargadores", icon: BatteryCharging },
  audio: { label: "Audio", icon: Headphones },
  gaming: { label: "Gaming", icon: Gamepad2 },
  accesorios: { label: "Accesorios", icon: Plus },
};

const chipOrder: Category[] = ["celulares", "forros", "vidrios", "cargadores", "gaming", "audio"];

export function StyleLab({
  directions,
  products,
  phoneModels,
}: {
  directions: Direction[];
  products: DemoProduct[];
  phoneModels: DemoModel[];
}) {
  const [active, setActive] = useState(directions[0]!.id);

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:py-10">
      <header className="mb-6 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Tienda Cel · WEB-02</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl dark:text-neutral-50">
          Elige la cara de la tienda
        </h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          La misma pantalla de inicio en tres estilos. Son interactivas: toca un modelo en
          &quot;¿Cuál es tu celular?&quot; y mira cómo se filtran los productos.
        </p>
      </header>

      {/* En el celular: una propuesta a la vez, con pestañas */}
      <div className="mb-4 flex gap-2 lg:hidden" role="tablist" aria-label="Propuestas">
        {directions.map((d) => (
          <button
            key={d.id}
            role="tab"
            aria-selected={active === d.id}
            onClick={() => setActive(d.id)}
            className={`h-10 flex-1 rounded-full text-sm font-medium transition-colors ${
              active === d.id
                ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                : "bg-white text-neutral-700 ring-1 ring-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:ring-neutral-800"
            }`}
          >
            {d.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {directions.map((d) => (
          <section key={d.id} className={`min-w-0 ${active === d.id ? "block" : "hidden lg:block"}`} aria-label={d.name}>
            <div className="mb-3">
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-50">
                {d.name} <span className="font-normal text-neutral-500">— {d.tagline}</span>
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">{d.why}</p>
              <Swatches d={d} />
            </div>
            <PhoneFrame d={d} products={products} phoneModels={phoneModels} />
          </section>
        ))}
      </div>
    </div>
  );
}

function Swatches({ d }: { d: Direction }) {
  const list = [d.colors.bg, d.colors.surface, d.colors.text, d.colors.primary, d.colors.accent, d.colors.sale];
  return (
    <div className="mt-2 flex gap-1.5" aria-hidden>
      {list.map((c, i) => (
        <span key={i} className="size-5 rounded-full ring-1 ring-black/10" style={{ background: c }} />
      ))}
    </div>
  );
}

function PhoneFrame({
  d,
  products,
  phoneModels,
}: {
  d: Direction;
  products: DemoProduct[];
  phoneModels: DemoModel[];
}) {
  const [modelId, setModelId] = useState<string | null>(null);
  const c = d.colors;
  const vars = {
    "--bg": c.bg,
    "--surface": c.surface,
    "--surface-alt": c.surfaceAlt,
    "--border": c.border,
    "--text": c.text,
    "--muted": c.muted,
    "--primary": c.primary,
    "--on-primary": c.onPrimary,
    "--accent": c.accent,
    "--sale": c.sale,
    "--r": `${d.radius}px`,
    "--r-sm": `${Math.max(8, d.radius - 6)}px`,
    fontFamily: `${d.fontVar}, system-ui, sans-serif`,
    colorScheme: d.dark ? "dark" : "light",
  } as CSSProperties;

  const model = phoneModels.find((m) => m.id === modelId) ?? null;
  const visible = model
    ? products.filter((p) => isCompatible(p, model.id))
    : products;

  return (
    <div className="mx-auto w-full max-w-[390px] min-w-0 rounded-[36px] bg-neutral-900 p-1.5 shadow-2xl ring-1 ring-black/20 sm:rounded-[44px] sm:p-2.5">
      <div
        style={vars}
        className="relative h-[720px] overflow-hidden rounded-[30px] bg-[var(--bg)] text-[var(--text)] sm:h-[760px] sm:rounded-[36px]"
      >
        <div className="no-scrollbar h-full overflow-y-auto pb-28">
          {/* Barra superior */}
          <div className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--bg)]/90 px-4 pt-3 pb-3 backdrop-blur">
            <div className="flex items-center justify-between">
              <Logo d={d} />
              <div className="flex items-center gap-1">
                <IconButton label="Buscar" icon={Search} />
                <div className="relative">
                  <IconButton label="Carrito" icon={ShoppingBag} />
                  <span className="absolute -top-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full bg-[var(--primary)] text-[10px] font-bold text-[var(--on-primary)]">
                    2
                  </span>
                </div>
              </div>
            </div>
            <label className="mt-3 flex h-11 items-center gap-2 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--muted)]">
              <Search className="size-4 shrink-0" aria-hidden />
              <span className="truncate">Busca: iPhone 13, forro, control play 5…</span>
            </label>
          </div>

          <div className="space-y-5 px-4 pt-4">
            {/* ¿Cuál es tu celular? */}
            <section className="rounded-[var(--r)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold">¿Cuál es tu celular?</h3>
                {model && (
                  <button
                    onClick={() => setModelId(null)}
                    className="flex items-center gap-1 text-xs font-medium text-[var(--muted)]"
                  >
                    <X className="size-3.5" aria-hidden /> Quitar
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                {model ? `Mostrando solo lo que le sirve a tu ${model.name}` : "Te mostramos solo lo que le sirve"}
              </p>
              <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
                {phoneModels.map((m) => {
                  const on = m.id === modelId;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setModelId(on ? null : m.id)}
                      aria-pressed={on}
                      className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                        on
                          ? "bg-[var(--primary)] text-[var(--on-primary)]"
                          : "bg-[var(--surface-alt)] text-[var(--text)]"
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Banner */}
            {!model && (
              <section
                className="relative overflow-hidden rounded-[var(--r)] p-5"
                style={{ background: `linear-gradient(135deg, ${c.heroFrom}, ${c.heroTo})`, color: c.onHero }}
              >
                <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Reacondicionados</p>
                <p className="mt-1 text-xl leading-tight font-extrabold">
                  iPhone con garantía,
                  <br />a precio de verdad
                </p>
                <p className="mt-1.5 text-xs opacity-85">Grado y batería a la vista. 3 meses de garantía.</p>
                <span
                  className="mt-3 inline-flex h-9 items-center rounded-full px-4 text-[13px] font-bold"
                  style={{ background: d.dark ? c.primary : "#FFFFFF", color: d.dark ? c.onPrimary : c.heroFrom }}
                >
                  Ver reacondicionados
                </span>
                <Smartphone
                  className="absolute -right-4 -bottom-6 size-32 rotate-12 opacity-15"
                  aria-hidden
                  strokeWidth={1.25}
                />
              </section>
            )}

            {/* Categorías */}
            <section>
              <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
                {chipOrder.map((cat) => {
                  const { label, icon: Icon } = categoryMeta[cat];
                  return (
                    <div key={cat} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
                      <span className="grid size-14 place-items-center rounded-[var(--r)] border border-[var(--border)] bg-[var(--surface)]">
                        <Icon className="size-6 text-[var(--primary)]" style={d.dark ? undefined : { color: c.primary }} aria-hidden />
                      </span>
                      <span className="text-[11px] font-semibold">{label}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Confianza */}
            <section className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-[var(--muted)]">
              <Trust icon={ShieldCheck} text="Garantía" />
              <Trust icon={Truck} text="Envíos a todo el país" />
              <Trust icon={MessageCircle} text="Te asesoramos" />
            </section>

            {/* Productos */}
            <section>
              <div className="mb-3 flex items-baseline justify-between">
                <h3 className="text-[15px] font-bold">{model ? `Para tu ${model.name}` : "Lo más pedido"}</h3>
                <span className="text-xs font-semibold text-[var(--primary)]" style={d.dark ? undefined : { color: c.primary }}>
                  Ver todo
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {visible.map((p) => (
                  <ProductCard key={p.id} p={p} d={d} />
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* WhatsApp flotante */}
        <span
          className="absolute right-4 bottom-[84px] grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg"
          aria-label="Escríbenos por WhatsApp"
        >
          <MessageCircle className="size-7" aria-hidden />
        </span>

        {/* Navegación inferior */}
        <nav className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)] px-2 pt-2 pb-5 text-[10px] font-semibold">
          <NavItem icon={House} label="Inicio" active d={d} />
          <NavItem icon={Search} label="Buscar" d={d} />
          <NavItem icon={Smartphone} label="Mi celu" d={d} />
          <NavItem icon={ShoppingBag} label="Carrito" d={d} />
        </nav>
      </div>
    </div>
  );
}

function Logo({ d }: { d: Direction }) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-8 place-items-center rounded-[var(--r-sm)] bg-[var(--primary)] text-[var(--on-primary)]">
        <Smartphone className="size-4.5" aria-hidden strokeWidth={2.5} />
      </span>
      <span className={`text-[17px] font-extrabold tracking-tight ${d.id === "neon" ? "uppercase" : ""}`}>
        tienda<span className="text-[var(--primary)]" style={d.dark ? undefined : { color: d.colors.primary }}>cel</span>
      </span>
    </div>
  );
}

function IconButton({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="grid size-10 place-items-center rounded-full" aria-label={label}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

function Trust({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-[var(--r-sm)] bg-[var(--surface-alt)] px-1 py-2.5">
      <Icon className="size-4 text-[var(--accent)]" aria-hidden />
      <span className="leading-tight">{text}</span>
    </div>
  );
}

function NavItem({ icon: Icon, label, active, d }: { icon: LucideIcon; label: string; active?: boolean; d: Direction }) {
  return (
    <span
      className="flex flex-col items-center gap-1"
      style={{ color: active ? d.colors.primary : d.colors.muted }}
    >
      <Icon className="size-5" aria-hidden strokeWidth={active ? 2.5 : 2} />
      {label}
    </span>
  );
}

function ProductCard({ p, d }: { p: DemoProduct; d: Direction }) {
  const { icon: Icon } = categoryMeta[p.category];
  const off = discountPercent(p.minPriceCop, p.compareAtPriceCop);
  const isPhone = p.category === "celulares";
  return (
    <article className="flex flex-col overflow-hidden rounded-[var(--r)] border border-[var(--border)] bg-[var(--surface)]">
      <div className="relative grid aspect-square place-items-center bg-[var(--surface-alt)]">
        <Icon className="size-14 opacity-60" style={{ color: d.colors.muted }} aria-hidden strokeWidth={1.25} />
        {off && (
          <span className="absolute top-2 left-2 rounded-full bg-[var(--sale)] px-2 py-0.5 text-[10px] font-bold text-white">
            -{off}%
          </span>
        )}
        {p.quality && (
          <span className="absolute top-2 right-2 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold uppercase">
            {p.quality === "aaa" ? "AAA" : p.quality === "original" ? "Original" : "Genérico"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-[11px] font-semibold text-[var(--muted)]">{p.brand}</p>
        <h4 className="line-clamp-2 text-[13px] leading-snug font-bold">{p.name}</h4>
        {p.conditionText ? (
          <p className="text-[10.5px] leading-snug font-semibold text-[var(--accent)]">{p.conditionText}</p>
        ) : isPhone ? (
          <p className="text-[10.5px] font-semibold text-[var(--accent)]">Nuevo · Garantía de marca</p>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-1 pt-1">
          <div className="min-w-0">
            {p.compareAtPriceCop ? (
              <p className="text-[10.5px] whitespace-nowrap text-[var(--muted)] line-through">{formatCop(p.compareAtPriceCop)}</p>
            ) : isPhone ? (
              <p className="text-[10.5px] font-semibold text-[var(--muted)]">desde</p>
            ) : null}
            <p className="text-[15px] leading-tight font-extrabold whitespace-nowrap">{formatCop(p.minPriceCop)}</p>
          </div>
          <span
            className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--primary)] text-[var(--on-primary)]"
            aria-label="Agregar al carrito"
          >
            <Plus className="size-4" aria-hidden strokeWidth={3} />
          </span>
        </div>
        {!p.inStock && <p className="text-[10.5px] font-semibold text-[var(--sale)]">Agotado</p>}
      </div>
    </article>
  );
}
