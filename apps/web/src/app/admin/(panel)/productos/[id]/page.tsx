import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { AdminProduct, adminEndpoints, buildPath } from "@tienda-celu/contracts";
import { FormMessage } from "@/components/admin/form-bits";
import { ProductForm } from "@/components/admin/product-form";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { VariantList } from "@/components/admin/variant-list";
import { adminGetOrNull, getUploadStatus, requireStaff } from "@/lib/admin/api";
import { formatDateTime } from "@/lib/admin/labels";
import { contractCategories } from "@/lib/contract-categories";
import { listPhoneModels, listSubcategories } from "@/lib/api";

export const metadata: Metadata = { title: "Producto" };

export default function AdminProductPage(props: PageProps<"/admin/productos/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminProductPageView {...props} />
    </Suspense>
  );
}

async function AdminProductPageView({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  const [{ id }, sp, user, models, uploads, subcategories] = await Promise.all([
    params,
    searchParams,
    requireStaff(),
    listPhoneModels(),
    getUploadStatus(),
    listSubcategories(),
  ]);
  const product = await adminGetOrNull(AdminProduct, buildPath(adminEndpoints.getProduct.path, { id }));
  if (!product) notFound();
  const canEdit = user.role === "admin";

  return (
    <>
      <PageHeader
        back={{ href: "/admin/productos", label: "Productos" }}
        title={product.name}
        subtitle={`Actualizado ${formatDateTime(product.updatedAt)}`}
        action={
          product.isActive && (
            <Link
              href={`/p/${product.slug}`}
              target="_blank"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-semibold hover:bg-accent"
            >
              Ver <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          )
        }
      />
      <div className="space-y-5">
        {sp.nuevo === "1" && <FormMessage done="Producto creado. Ya está en la tienda si lo dejaste visible." />}
        {!canEdit && (
          <p className="rounded-lg bg-secondary px-3 py-2 text-[13px] text-muted-foreground">
            Puedes ajustar el stock. Para cambiar precios o datos, pídeselo al administrador.
          </p>
        )}
        <VariantList
          productId={product.id}
          variants={product.variants}
          canEdit={canEdit}
          uploads={{ enabled: uploads.productImages, reason: uploads.reason }}
        />
        <section>
          <h2 className="mb-2 text-[15px] font-bold">Datos del producto</h2>
          <ProductForm
            product={product}
            phoneModels={models.items}
            subcategories={subcategories}
            categories={contractCategories}
            canEdit={canEdit}
            uploads={{ enabled: uploads.productImages, reason: uploads.reason }}
          />
        </section>
      </div>
    </>
  );
}
