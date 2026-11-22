import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffListResponse, adminEndpoints } from "@tienda-celu/contracts";
import { StaffManager } from "@/components/admin/staff-manager";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";

export const metadata: Metadata = { title: "Equipo" };

/** Solo el admin gestiona empleados. */
export default function TeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TeamPageView />
    </Suspense>
  );
}

async function TeamPageView() {
  const me = await requireStaff("admin");
  const data = await adminGet(StaffListResponse, adminEndpoints.listStaff.path);
  return (
    <>
      <PageHeader back={{ href: "/admin/mas", label: "Más" }} title="Equipo" subtitle="Quién entra al panel y qué puede hacer." />
      <StaffManager staff={data.items} meId={me.id} />
    </>
  );
}
