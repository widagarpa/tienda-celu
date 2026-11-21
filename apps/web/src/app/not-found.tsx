import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { whatsappLink } from "@/lib/whatsapp";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <SearchX className="size-8" aria-hidden />
      </span>
      <h1 className="text-xl font-bold">No encontramos esta página</h1>
      <p className="text-sm text-muted-foreground">
        Puede que el producto ya no esté disponible. Mira lo que tenemos o pregúntanos por WhatsApp: si no lo tenemos, te lo conseguimos.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link href="/" className={buttonVariants({ className: "h-11 rounded-full px-6" })}>
          Ir al inicio
        </Link>
        <a
          href={whatsappLink("¡Hola! Estoy buscando un producto que no encontré en la tienda.")}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", className: "h-11 rounded-full px-6" })}
        >
          Preguntar por WhatsApp
        </a>
      </div>
    </div>
  );
}
