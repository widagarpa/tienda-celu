import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSubcategoryListResponse, adminEndpoints } from "@tienda-celu/contracts";
import { SubcategoryManager } from "@/components/admin/subcategory-manager";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";
import { contractCategories } from "@/lib/contract-categories";

export const metadata: Metadata = { title: "Subcategorías" };

/** (0.17.0) Solo el admin las maneja. */
export default function SubcategoriesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SubcategoriesPageView />
    </Suspense>
  );
}

async function SubcategoriesPageView() {
  await requireStaff("admin");
  const data = await adminGet(AdminSubcategoryListResponse, adminEndpoints.listSubcategories.path);
  return (
    <>
      <PageHeader
        back={{ href: "/admin/mas", label: "Más" }}
        title="Subcategorías"
        subtitle="Los “Tipos” de cada categoría: salen como filtro en el buscador de la tienda."
      />
      <SubcategoryManager items={data.items} categories={contractCategories} />
    </>
  );
}
