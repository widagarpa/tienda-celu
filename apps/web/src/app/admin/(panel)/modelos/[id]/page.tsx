import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { FormMessage } from "@/components/admin/form-bits";
import { PhoneModelForm } from "@/components/admin/phone-model-form";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/api";
import { listPhoneModels } from "@/lib/api";

export const metadata: Metadata = { title: "Modelo de celular" };

/** Editar un modelo (solo admin). La dirección (slug) no cambia: los enlaces guardados siguen sirviendo. */
export default function EditPhoneModelPage(props: PageProps<"/admin/modelos/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditPhoneModelPageView {...props} />
    </Suspense>
  );
}

async function EditPhoneModelPageView({ params, searchParams }: PageProps<"/admin/modelos/[id]">) {
  const [{ id }, sp, , models] = await Promise.all([params, searchParams, requireStaff("admin"), listPhoneModels()]);
  const model = models.items.find((m) => m.id === id);
  if (!model) notFound();
  const brands = [...new Set(models.items.map((m) => m.brand))].sort();
  const storeHref = `/buscar?modelo=${model.slug}`;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/modelos", label: "Modelos" }}
        title={`${model.brand} ${model.name}`}
        subtitle={<>En la tienda: {storeHref}</>}
        action={
          <Link
            href={storeHref}
            target="_blank"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-4 text-sm font-semibold hover:bg-accent"
          >
            Ver <ExternalLink className="size-4" aria-hidden />
          </Link>
        }
      />
      <div className="space-y-4">
        {sp.nuevo === "1" && <FormMessage done="Modelo creado. Ya sale en “¿Cuál es tu celular?”." />}
        <PhoneModelForm model={model} brands={brands} />
      </div>
    </>
  );
}
