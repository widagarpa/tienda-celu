import { House, Search, ShoppingBag, Smartphone, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Navegación principal: barra inferior en celular, enlaces en el header en escritorio. */
export const navItems: NavItem[] = [
  { href: "/", label: "Inicio", icon: House },
  { href: "/buscar", label: "Buscar", icon: Search },
  { href: "/mi-celu", label: "Mi celu", icon: Smartphone },
  { href: "/carrito", label: "Carrito", icon: ShoppingBag },
];
