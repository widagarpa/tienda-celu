import { Suspense } from "react";
import Link from "next/link";
import { AdminBottomNav, AdminBottomNavView, AdminTopNav, AdminTopNavView } from "@/components/admin/admin-nav";
import { ListSkeleton } from "@/components/admin/ui";
import { requireLayoutStaff } from "@/lib/admin/api";

/** Marco del panel: menú y verificación de sesión antes de mostrar cualquier pantalla. */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
          <Link href="/admin" className="text-[15px] font-extrabold tracking-tight">
            Tienda Celu <span className="font-semibold text-muted-foreground">· Panel</span>
          </Link>
          <Suspense fallback={<AdminTopNavView />}>
            <AdminTopNav />
          </Suspense>
          <Suspense fallback={<span className="h-9 w-28 animate-pulse rounded-full bg-secondary" />}>
            <UserChip />
          </Suspense>
        </div>
      </header>
      <main className="pb-safe-nav mx-auto w-full max-w-3xl flex-1 px-4 pt-4 md:pb-10">
        <Suspense fallback={<ListSkeleton />}>
          <Gate>{children}</Gate>
        </Suspense>
      </main>
      <Suspense fallback={<AdminBottomNavView />}>
        <AdminBottomNav />
      </Suspense>
    </>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  await requireLayoutStaff();
  return children;
}

async function UserChip() {
  const user = await requireLayoutStaff();
  return (
    <Link
      href="/admin/cuenta"
      className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-secondary pr-3 pl-1 text-[13px] font-semibold"
      title={user.email}
    >
      <span className="grid size-7 place-items-center rounded-full bg-primary text-[12px] font-bold text-primary-foreground">
        {user.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="max-w-24 truncate">{user.name.split(" ")[0]}</span>
    </Link>
  );
}
