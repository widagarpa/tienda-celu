"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CartCount } from "@/components/cart/cart-count";
import { navItems } from "./nav-items";

/** Barra inferior tipo app, solo en celular: una píldora de vidrio flotante, despegada del borde. */
export function BottomNav() {
  const pathname = usePathname();
  return <BottomNavView activeHref={pathname} />;
}

/** Versión sin ruta activa, para el fallback de Suspense mientras se resuelve la URL. */
export function BottomNavView({ activeHref }: { activeHref?: string }) {
  return (
    <nav
      aria-label="Principal"
      className="glass fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-full md:hidden"
    >
      <ul className="grid h-16 grid-cols-4 gap-1 p-1.5">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? activeHref === "/" : activeHref?.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors",
                  active ? "bg-primary/12 text-primary dark:bg-primary/15" : "text-muted-foreground active:bg-primary/5",
                )}
              >
                <span className="relative">
                  <Icon className="size-[22px]" strokeWidth={active ? 2.5 : 2} aria-hidden />
                  {href === "/carrito" && <CartCount className="absolute -top-1.5 -right-2.5" />}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
