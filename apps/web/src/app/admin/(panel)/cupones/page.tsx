import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminCouponListResponse, adminEndpoints } from "@tienda-celu/contracts";
import { CouponManager } from "@/components/admin/coupon-manager";
import { PageHeader, PageSkeleton } from "@/components/admin/ui";
import { adminGet, requireStaff } from "@/lib/admin/api";

export const metadata: Metadata = { title: "Cupones" };

/** (0.16.0) Solo el admin crea y edita cupones. */
export default function CouponsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CouponsPageView />
    </Suspense>
  );
}

async function CouponsPageView() {
  await requireStaff("admin");
  const data = await adminGet(AdminCouponListResponse, adminEndpoints.listCoupons.path);
  return (
    <>
      <PageHeader
        back={{ href: "/admin/mas", label: "Más" }}
        title="Cupones"
        subtitle="Códigos de descuento. El cliente los escribe al pagar."
      />
      <CouponManager coupons={data.items} />
    </>
  );
}
