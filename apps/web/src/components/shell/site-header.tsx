import Link from "next/link";
import { Search, ShoppingBag } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CartCount } from "@/components/cart/cart-count";
import { navItems } from "./nav-items";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4">
        <Logo />

        {/* Escritorio: enlaces en línea */}
        <nav aria-label="Principal" className="hidden items-center gap-1 md:flex">
          {navItems.slice(0, 3).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/buscar"
            aria-label="Buscar"
            className="grid size-10 place-items-center rounded-full transition-colors hover:bg-accent md:hidden"
          >
            <Search className="size-5" aria-hidden />
          </Link>
          <Link
            href="/carrito"
            aria-label="Carrito"
            className="relative grid size-10 place-items-center rounded-full transition-colors hover:bg-accent"
          >
            <ShoppingBag className="size-5" aria-hidden />
            <CartCount className="absolute top-0.5 right-0" />
          </Link>
        </div>
      </div>
    </header>
  );
}
