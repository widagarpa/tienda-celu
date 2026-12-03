"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Package, Receipt, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Inicio", icon: Home },
  { href: "/admin/pedidos", label: "Pedidos", icon: Receipt },
  { href: "/admin/productos", label: "Productos", icon: Package },
  { href: "/admin/retomas", label: "Retomas", icon: Repeat },
  { href: "/admin/mas", label: "Más", icon: LayoutGrid },
];

/** Rutas que viven dentro de "Más". */
const underMore = ["/admin/inventario", "/admin/equipo", "/admin/cuenta", "/admin/cupones", "/admin/subcategorias", "/admin/modelos", "/admin/busquedas"];

function isActive(href: string, path: string | null | undefined) {
  if (!path) return false;
  if (href === "/admin") return path === "/admin";
  if (href === "/admin/mas") return path.startsWith("/admin/mas") || underMore.some((p) => path.startsWith(p));
  return path.startsWith(href);
}

/** Barra inferior en celular (fuera del header: su desenfoque atraparía el position: fixed). */
export function AdminBottomNav() {
  return <AdminBottomNavView path={usePathname()} />;
}

/** Sin ruta activa: fallback de Suspense mientras se resuelve la URL. */
export function AdminBottomNavView({ path }: { path?: string | null }) {
  return (
    <nav aria-label="Panel" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur-md md:hidden">
      <ul className="mx-auto grid h-16 max-w-md grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(href, path);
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
                <Icon className="size-[22px]" strokeWidth={active ? 2.5 : 2} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
);
}

/** Menú superior en pantallas grandes. */
export function AdminTopNav() {
  return <AdminTopNavView path={usePathname()} />;
}

export function AdminTopNavView({ path }: { path?: string | null }) {
  return (
      <nav aria-label="Panel" className="hidden md:block">
      <ul className="flex gap-1">
        {items.map(({ href, label }) => {
          const active = isActive(href, path);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center rounded-full px-3.5 text-sm font-semibold transition-colors",
                  active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary",
                )}
              >
                {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
  );
}
