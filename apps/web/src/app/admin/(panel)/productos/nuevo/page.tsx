import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductForm } from "@/components/admin/product-form";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { getUploadStatus, requireStaff } from "@/lib/admin/api";
import { listPhoneModels, listSubcategories } from "@/lib/api";
import { contractCategories } from "@/lib/contract-categories";

export const metadata: Metadata = { title: "Nuevo producto" };

/** Solo el admin crea productos. */
export default function NewProductPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewProductPageView />
    </Suspense>
  );
}

async function NewProductPageView() {
  const [, models, uploads, subcategories] = await Promise.all([requireStaff("admin"), listPhoneModels(), getUploadStatus(), listSubcategories()]);
  return (
    <>
      <PageHeader back={{ href: "/admin/productos", label: "Productos" }} title="Nuevo producto" />
      <ProductForm
        phoneModels={models.items}
        subcategories={subcategories}
        categories={contractCategories}
        canEdit
        uploads={{ enabled: uploads.productImages, reason: uploads.reason }}
      />
    </>
  );
}
