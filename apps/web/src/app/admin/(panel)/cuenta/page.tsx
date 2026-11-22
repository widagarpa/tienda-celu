import type { Metadata } from "next";
import { Suspense } from "react";
import { PasswordForm } from "@/components/admin/password-form";
import { Card, CardTitle, PageHeader, Row, PageSkeleton } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/api";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function AccountPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AccountPageView />
    </Suspense>
  );
}

async function AccountPageView() {
  const user = await requireStaff();
  return (
    <>
      <PageHeader back={{ href: "/admin/mas", label: "Más" }} title="Mi cuenta" />
      <div className="space-y-3">
        <Card>
          <dl>
            <Row label="Nombre">{user.name}</Row>
            <Row label="Correo">{user.email}</Row>
            <Row label="Rol">{user.role === "admin" ? "Administrador" : "Empleado"}</Row>
          </dl>
        </Card>
        <Card>
          <CardTitle>Cambiar mi clave</CardTitle>
          <p className="mb-3 text-[12.5px] text-muted-foreground">Mínimo 10 caracteres. Se cierran tus sesiones en otros equipos.</p>
          <PasswordForm />
        </Card>
      </div>
    </>
  );
}
