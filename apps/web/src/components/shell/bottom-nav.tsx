"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CartCount } from "@/components/cart/cart-count";
import { navItems } from "./nav-items";

/** Barra inferior tipo app, solo en celular. */
export function BottomNav() {
  const pathname = usePathname();
  return <BottomNavView activeHref={pathname} />;
}

/** Versión sin ruta activa, para el fallback de Suspense mientras se resuelve la URL. */
export function BottomNavView({ activeHref }: { activeHref?: string }) {
  return (
    <nav
      aria-label="Principal"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-4">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? activeHref === "/" : activeHref?.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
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
