import Link from "next/link";
import { ShieldCheck, Smartphone } from "lucide-react";
import { REFURBISHED_WARRANTY_MONTHS as warranty } from "@/lib/site";

/** Banner principal: reacondicionados con garantía (lo que más confianza necesita). */
export function Hero() {
  return (
    <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-hero-from to-hero-to p-5 text-hero-foreground sm:p-8">
      <p className="text-xs font-bold tracking-wider uppercase opacity-80">Reacondicionados</p>
      <h1 className="mt-1 max-w-[16ch] text-[22px] leading-tight font-extrabold sm:text-3xl">
        Celulares con garantía, a precio de verdad
      </h1>
      <p className="mt-2 flex items-center gap-1.5 text-[13px] opacity-90 sm:text-sm">
        <ShieldCheck className="size-4 shrink-0" aria-hidden />
        Grado y batería a la vista. Garantía de {warranty.min} a {warranty.max} meses.
      </p>
      <Link
        href="/buscar?condicion=reacondicionado"
        className="mt-4 inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-bold text-[#1e40af] transition-transform active:scale-95"
      >
        Ver reacondicionados
      </Link>
      <Smartphone
        className="pointer-events-none absolute -right-6 -bottom-8 size-36 rotate-12 opacity-15 sm:right-6 sm:size-48"
        strokeWidth={1.25}
        aria-hidden
      />
    </section>
  );
}
