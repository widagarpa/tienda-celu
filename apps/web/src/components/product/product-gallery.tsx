"use client";

import { useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSelectedVariant } from "./selected-variant";

/** Una foto de la galería, ya armada en el servidor (foto grande y miniatura). */
export type GallerySlide = { key: string; photo: ReactNode; thumb: ReactNode };

/**
 * Galería de la ficha (WEB-06). Muestra las fotos propias de la variante elegida o, si no tiene,
 * las del producto. En el celular se pasa con el dedo (scroll-snap, sin librerías); debajo van
 * las miniaturas y en el computador, flechas. Las fotos llegan hechas desde el servidor: aquí solo
 * se decide cuáles se ven.
 */
export function ProductGallery({
  name,
  general,
  byVariant,
}: {
  name: string;
  general: GallerySlide[];
  byVariant: Record<string, GallerySlide[]>;
}) {
  const [variantId] = useSelectedVariant();
  const own = byVariant[variantId];
  // Al cambiar de juego de fotos se vuelve a la primera.
  return <Carousel key={own ? variantId : "producto"} name={name} slides={own ?? general} />;
}

function Carousel({ name, slides }: { name: string; slides: GallerySlide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const many = slides.length > 1;

  function go(i: number) {
    const el = track.current;
    if (!el) return;
    const to = Math.max(0, Math.min(slides.length - 1, i));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: to * el.clientWidth, behavior: still ? "instant" : "smooth" });
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border bg-card">
        <div
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget;
            setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
          }}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role={many ? "region" : undefined}
          aria-roledescription={many ? "carrusel" : undefined}
          aria-label={many ? `Fotos de ${name}` : undefined}
        >
          {slides.map((s, i) => (
            <div
              key={s.key}
              className="w-full shrink-0 snap-center"
              role={many ? "group" : undefined}
              aria-roledescription={many ? "foto" : undefined}
              aria-label={many ? `${i + 1} de ${slides.length}` : undefined}
            >
              {s.photo}
            </div>
          ))}
        </div>
        {many && (
          <>
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
              {active + 1}/{slides.length}
            </span>
            <Arrow side="left" disabled={active === 0} onClick={() => go(active - 1)} />
            <Arrow side="right" disabled={active === slides.length - 1} onClick={() => go(active + 1)} />
          </>
        )}
      </div>

      {many && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" aria-label="Miniaturas">
          {slides.map((s, i) => (
            <li key={s.key} className="shrink-0">
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === active || undefined}
                className={cn(
                  "block size-16 overflow-hidden rounded-lg border-2 transition",
                  i === active ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                {s.thumb}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Arrow({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Foto anterior" : "Foto siguiente"}
      className={cn(
        "absolute top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full border bg-card/90 shadow-sm transition-opacity disabled:opacity-0 md:grid",
        side === "left" ? "left-2.5" : "right-2.5",
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
