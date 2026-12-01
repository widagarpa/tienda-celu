import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Piezas de las páginas de políticas (BIZ-03). Texto corto, títulos claros y listas: se leen
 * en el celular. Fecha de última actualización en POLICIES_UPDATED.
 */
export const POLICIES_UPDATED = "1 de diciembre de 2026";

export const policyPages = [
  { href: "/garantia", label: "Garantía" },
  { href: "/envios", label: "Envíos y entregas" },
  { href: "/cambios-y-devoluciones", label: "Cambios y devoluciones" },
  { href: "/terminos", label: "Términos y condiciones" },
  { href: "/privacidad", label: "Tratamiento de datos" },
] as const;

export function PolicyPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-2xl px-4 pt-4 pb-6 sm:pt-8">
      <header className="mb-5">
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Políticas de la tienda</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">{intro}</p>
        <p className="mt-1 text-[12px] text-muted-foreground">Última actualización: {POLICIES_UPDATED}</p>
      </header>
      <div className="space-y-6 text-[15px] leading-relaxed">{children}</div>
      <nav aria-label="Otras políticas" className="mt-10 border-t pt-5">
        <p className="mb-2 text-[13px] font-semibold">Otras políticas</p>
        <ul className="flex flex-wrap gap-2">
          {policyPages
            .filter((p) => p.label !== title)
            .map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="inline-flex h-9 items-center rounded-full bg-secondary px-3.5 text-[13px] font-semibold hover:bg-accent">
                  {p.label}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </article>
  );
}

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-2.5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-primary">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

export function Callout({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border bg-accent/50 p-4 text-[14px]">{children}</div>;
}

export function A({ href, children }: { href: string; children: ReactNode }) {
  const className = "font-semibold text-primary underline-offset-2 hover:underline";
  // Otro sitio (la SIC): se abre aparte para no sacar al cliente de la tienda.
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
