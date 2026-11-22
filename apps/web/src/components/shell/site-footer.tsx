import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { whatsappLink } from "@/lib/whatsapp";

const links = [
  { href: "/buscar", label: "Buscar productos" },
  { href: "/buscar?condicion=reacondicionado", label: "Celulares reacondicionados" },
  { href: "/retoma", label: "Retoma: tu celu como parte de pago" },
  { href: "/mi-celu", label: "Accesorios para mi celular" },
  { href: "/pedido", label: "Rastrear mi pedido" },
];

export function SiteFooter() {
  return (
    <footer className="pb-safe-nav mt-12 border-t bg-card md:pb-8">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-8 sm:grid-cols-[1fr_auto]">
        <div className="space-y-2">
          <Logo />
          <p className="max-w-xs text-[13px] text-muted-foreground">
            Celulares nuevos y reacondicionados con garantía, forros, vidrio templado y accesorios. Envíos a toda Colombia.
          </p>
          <a
            href={whatsappLink("¡Hola! Tengo una pregunta.")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-[13px] font-semibold text-primary underline-offset-2 hover:underline"
          >
            Escríbenos por WhatsApp
          </a>
        </div>
        <nav aria-label="Enlaces útiles">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-muted-foreground transition-colors hover:text-foreground">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-[11.5px] text-muted-foreground sm:col-span-2">Tienda Celu · Hecho en Colombia</p>
      </div>
    </footer>
  );
}
