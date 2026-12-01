import type { Metadata } from "next";
import { Suspense } from "react";
import { PhoneModelForm } from "@/components/admin/phone-model-form";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/api";
import { listPhoneModels } from "@/lib/api";

export const metadata: Metadata = { title: "Nuevo modelo de celular" };

/** Solo el admin crea modelos. */
export default function NewPhoneModelPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewPhoneModelPageView />
    </Suspense>
  );
}

async function NewPhoneModelPageView() {
  const [, models] = await Promise.all([requireStaff("admin"), listPhoneModels()]);
  const brands = [...new Set(models.items.map((m) => m.brand))].sort();
  return (
    <>
      <PageHeader
        back={{ href: "/admin/modelos", label: "Modelos" }}
        title="Nuevo modelo de celular"
        subtitle="Sale en “¿Cuál es tu celular?”, en la compatibilidad de los accesorios y en la retoma."
      />
      <PhoneModelForm brands={brands} />
    </>
  );
}
