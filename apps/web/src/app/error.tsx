"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/lib/whatsapp";

/**
 * Error inesperado (por ejemplo, la API no responde). En vez de una pantalla técnica,
 * el cliente puede reintentar o pedir por WhatsApp: nunca se queda sin cómo comprar.
 */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <WifiOff className="size-8" aria-hidden />
      </span>
      <h1 className="text-xl font-bold">Algo falló al cargar</h1>
      <p className="text-sm text-muted-foreground">
        Puede ser tu conexión o un problema nuestro. Inténtalo de nuevo; si sigue, escríbenos por WhatsApp y te atendemos.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button className="h-11 rounded-full px-6" onClick={() => reset()}>
          <RefreshCw className="size-4" aria-hidden /> Reintentar
        </Button>
        <a
          href={whatsappLink("¡Hola! La tienda en línea no me cargó. ¿Me ayudan con mi compra?")}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center rounded-full bg-whatsapp px-6 text-sm font-bold text-whatsapp-foreground"
        >
          Pedir por WhatsApp
        </a>
      </div>
    </div>
  );
}
