"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

/**
 * Rutas que ya tienen su propio botón de WhatsApp: ahí el flotante estorba. En la ficha (/p/)
 * además tapaba el borde de "Agregar al carrito" en el celular; allí está "Preguntar por WhatsApp".
 */
const HIDDEN_ON = ["/carrito", "/checkout", "/pedido/", "/retoma", "/p/"];

/**
 * Botón flotante de WhatsApp. En celular queda encima de la barra inferior. Se esconde mientras se
 * baja por la página (tapaba el "+" de las tarjetas de la columna derecha) y vuelve al subir o arriba.
 */
export function WhatsAppFab() {
  const pathname = usePathname();
  const hidden = useHideOnScrollDown();
  if (HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;
  return (
    <a
      href={whatsappLink("¡Hola! Vengo de la tienda en línea y tengo una pregunta.")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escríbenos por WhatsApp"
      className={cn(
        "fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 grid size-14 place-items-center rounded-full bg-whatsapp text-whatsapp-foreground shadow-lg shadow-black/15 transition-[translate,opacity,scale] duration-200 hover:scale-105 active:scale-95 md:right-6 md:bottom-6",
        hidden && "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <WhatsAppIcon className="size-7" />
    </a>
  );
}

/** true mientras el cliente va bajando (más de 8 px desde el último cambio); false al subir o cerca del inicio. */
function useHideOnScrollDown() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (Math.abs(y - last) < 8) return;
        setHidden(y > last && y > 120);
        last = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return hidden;
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.56.93.95-3.47-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.23-9.43 9.44-9.43a9.37 9.37 0 0 1 6.67 2.77 9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.43-9.45 9.43m8.04-17.47A11.3 11.3 0 0 0 12.05.7C5.78.7.68 5.8.68 12.06c0 2 .52 3.96 1.52 5.68L.6 23.6l5.99-1.57a11.34 11.34 0 0 0 5.45 1.39h.01c6.27 0 11.37-5.1 11.37-11.37 0-3.04-1.18-5.89-3.33-8.04" />
    </svg>
  );
}
