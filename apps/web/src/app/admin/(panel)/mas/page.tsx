import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Boxes, ChevronRight, ExternalLink, FolderTree, KeyRound, LogOut, SearchX, Smartphone, Tags, TicketPercent, Users } from "lucide-react";
import { logoutAction } from "@/actions/admin";
import { CloudinaryCheck } from "@/components/admin/cloudinary-check";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/api";

export const metadata: Metadata = { title: "Más" };

export default function MorePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MorePageView />
    </Suspense>
  );
}

async function MorePageView() {
  const user = await requireStaff();
  const links = [
    { href: "/admin/inventario", label: "Inventario", hint: "Stock de todo y alertas de pocas unidades", icon: Boxes },
    { href: "/admin/busquedas", label: "Lo que buscan y no tenemos", hint: "Búsquedas sin resultados: qué traer", icon: SearchX },
    { href: "/admin/retomas/precios", label: "Precios de retoma", hint: "Cuánto pagamos por cada modelo", icon: Tags },
    ...(user.role === "admin"
      ? [
          { href: "/admin/cupones", label: "Cupones", hint: "Códigos de descuento con fechas y límites de uso", icon: TicketPercent },
          { href: "/admin/subcategorias", label: "Subcategorías", hint: "Los “Tipos” de cada categoría: crear, ordenar, desactivar", icon: FolderTree },
          { href: "/admin/modelos", label: "Modelos de celular", hint: "Los de “¿Cuál es tu celular?”: conector y búsqueda", icon: Smartphone },
          { href: "/admin/equipo", label: "Equipo", hint: "Empleados, roles y claves", icon: Users },
        ]
      : []),
    { href: "/admin/cuenta", label: "Mi cuenta", hint: "Cambiar mi clave", icon: KeyRound },
  ];
  return (
    <>
      <PageHeader title="Más" subtitle={`${user.name} · ${user.role === "admin" ? "Administrador" : "Empleado"}`} />
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {links.map(({ href, label, hint, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-accent/50">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-[12.5px] text-muted-foreground">{hint}</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {user.role === "admin" && <CloudinaryCheck />}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Link href="/" target="_blank" className="flex h-12 items-center justify-center gap-2 rounded-lg bg-secondary text-sm font-semibold hover:bg-accent">
          Ver la tienda <ExternalLink className="size-4" aria-hidden />
        </Link>
        <form action={logoutAction}>
          <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-destructive/10 text-sm font-semibold text-destructive hover:bg-destructive/20">
            <LogOut className="size-4" aria-hidden /> Cerrar sesión
          </button>
        </form>
      </div>
    </>
  );
}
