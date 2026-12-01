import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ExternalLink, Facebook, Instagram, Music2 } from "lucide-react";
import { policyPages } from "@/components/legal/policy";
import { SIC_URL, SOCIAL } from "@/lib/site";
import { whatsappLink } from "@/lib/whatsapp";

const social = [
  { href: SOCIAL.instagram, label: "Instagram", icon: Instagram },
  { href: SOCIAL.facebook, label: "Facebook", icon: Facebook },
  { href: SOCIAL.tiktok, label: "TikTok", icon: Music2 },
].filter((s): s is typeof s & { href: string } => !!s.href);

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
            Celulares nuevos y reacondicionados con garantía, forros, vidrio templado y accesorios. En Pereira, con envíos a toda Colombia.
          </p>
          <a
            href={whatsappLink("¡Hola! Tengo una pregunta.")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-[13px] font-semibold text-primary underline-offset-2 hover:underline"
          >
            Escríbenos por WhatsApp
          </a>
          {social.length > 0 && (
            <ul className="flex gap-2 pt-1" aria-label="Redes sociales">
              {social.map(({ href, label, icon: Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${label} de Tienda Celu`}
                    className="grid size-10 place-items-center rounded-full bg-secondary text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                  >
                    <Icon className="size-[18px]" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          )}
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
        <nav aria-label="Políticas" className="sm:col-span-2">
          <ul className="flex flex-wrap gap-x-4 gap-y-2 border-t pt-4 text-[12.5px]">
            {policyPages.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-muted-foreground transition-colors hover:text-foreground">
                  {l.label}
                </Link>
              </li>
            ))}
            {/* Enlace visible a la autoridad de protección al consumidor (Ley 1480, art. 50, parágrafo). */}
            <li>
              <a
                href={SIC_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                Superintendencia de Industria y Comercio (SIC)
                <ExternalLink className="size-3" aria-hidden />
                <span className="sr-only"> (se abre en otra pestaña)</span>
              </a>
            </li>
          </ul>
        </nav>
        <p className="text-[11.5px] text-muted-foreground sm:col-span-2">Tienda Celu · Hecho en Colombia</p>
      </div>
    </footer>
  );
}
