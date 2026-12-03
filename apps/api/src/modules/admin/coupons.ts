/** (0.16.0, API-12) Cupones en el panel: el admin crea, edita y desactiva. */
import { Prisma, type Coupon, type PrismaClient } from "@prisma/client";
import type {
  AdminCoupon,
  AdminCouponCreate as CreateSchema,
  AdminCouponUpdate as UpdateSchema,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import { badRequest, conflict, notFound } from "../../errors.ts";
import { couponStatus } from "../orders/coupons.ts";

type CreateInput = z.output<typeof CreateSchema>;
type UpdateInput = z.output<typeof UpdateSchema>;

function toAdminCoupon(c: Coupon): AdminCoupon {
  return {
    id: c.id,
    code: c.code,
    type: c.type,
    value: c.value,
    description: c.description ?? undefined,
    startsAt: c.startsAt?.toISOString(),
    endsAt: c.endsAt?.toISOString(),
    isActive: c.isActive,
    minSubtotalCop: c.minSubtotalCop ?? undefined,
    maxUses: c.maxUses ?? undefined,
    maxUsesPerWhatsapp: c.maxUsesPerWhatsapp ?? undefined,
    usedCount: c.usedCount,
    status: couponStatus(c),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function assertRules(c: Pick<Coupon, "type" | "value" | "startsAt" | "endsAt">): void {
  if (c.type === "porcentaje" && c.value > 100) throw badRequest("Un descuento en porcentaje va de 1 a 100.", { field: "value" });
  if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) {
    throw badRequest("La fecha de fin debe ser posterior a la de inicio.", { field: "endsAt" });
  }
}

/** undefined = no cambiar, null = quitar, texto = fecha nueva. */
const toDate = (v: string | null | undefined) => (v == null ? v : new Date(v));

export async function listCoupons(db: PrismaClient): Promise<AdminCoupon[]> {
  const rows = await db.coupon.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return rows.map((c) => toAdminCoupon(c));
}

export async function createCoupon(db: PrismaClient, input: CreateInput): Promise<AdminCoupon> {
  const data = { ...input, startsAt: toDate(input.startsAt), endsAt: toDate(input.endsAt) };
  assertRules({ ...data, startsAt: data.startsAt ?? null, endsAt: data.endsAt ?? null });
  try {
    return toAdminCoupon(await db.coupon.create({ data }));
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw conflict(`Ya existe un cupón con el código ${input.code}.`, { field: "code" });
    }
    throw e;
  }
}

export async function updateCoupon(db: PrismaClient, id: string, input: UpdateInput): Promise<AdminCoupon> {
  const current = await db.coupon.findUnique({ where: { id } });
  if (!current) throw notFound("No existe ese cupón.");
  const data = { ...input, startsAt: toDate(input.startsAt), endsAt: toDate(input.endsAt) };
  assertRules({
    type: data.type ?? current.type,
    value: data.value ?? current.value,
    startsAt: data.startsAt === undefined ? current.startsAt : data.startsAt,
    endsAt: data.endsAt === undefined ? current.endsAt : data.endsAt,
  });
  return toAdminCoupon(await db.coupon.update({ where: { id }, data }));
}
