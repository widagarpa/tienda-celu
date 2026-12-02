import Link from "next/link";
import { ShieldCheck, Smartphone } from "lucide-react";
import { WARRANTY_MONTHS } from "@/lib/site";

/** Banner principal: reacondicionados con garantía (lo que más confianza necesita). */
export function Hero() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-hero-from to-hero-to px-5 py-7 text-hero-foreground sm:px-10 sm:py-12">
      <p className="text-xs font-bold tracking-wider uppercase opacity-80">Reacondicionados</p>
      <h1 className="mt-1.5 max-w-[14ch] text-[28px] leading-[1.1] font-extrabold tracking-tight sm:text-5xl">
        Celulares con garantía, a precio de verdad
      </h1>
      <p className="mt-3 flex items-center gap-1.5 text-[13px] opacity-90 sm:text-base">
        <ShieldCheck className="size-4 shrink-0" aria-hidden />
        Grado y batería a la vista. Garantía de {WARRANTY_MONTHS.reacondicionado} meses.
      </p>
      <Link
        href="/buscar?condicion=reacondicionado"
        className="mt-5 inline-flex h-11 items-center rounded-full bg-white px-6 text-[15px] font-bold text-hero-from transition-transform active:scale-95"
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
