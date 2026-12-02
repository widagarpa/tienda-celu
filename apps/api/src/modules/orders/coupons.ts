/** (0.16.0, API-12) Reglas de los cupones: vigencia, estado, mínimo, usos y descuento. */
import type { Coupon, Prisma, PrismaClient } from "@prisma/client";
import type { CouponStatus } from "@tienda-celu/contracts";
import { AppError, badRequest } from "../../errors.ts";
import { formatCop } from "../../lib/format.ts";

type Db = PrismaClient | Prisma.TransactionClient;

const dateFmt = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "long", year: "numeric" });

export const normalizeCouponCode = (raw: string) => raw.trim().toUpperCase();

export function couponStatus(c: Coupon, now = new Date()): CouponStatus {
  if (!c.isActive) return "inactivo";
  if (c.endsAt && c.endsAt <= now) return "vencido";
  if (c.maxUses != null && c.usedCount >= c.maxUses) return "agotado";
  if (c.startsAt && c.startsAt > now) return "programado";
  return "vigente";
}

/** Descuento sobre el subtotal de productos (el envío no se descuenta), nunca mayor que el subtotal. */
export function couponDiscount(c: Pick<Coupon, "type" | "value">, subtotalCop: number): number {
  const discount = c.type === "porcentaje" ? Math.floor((subtotalCop * c.value) / 100) : c.value;
  return Math.min(discount, subtotalCop);
}

/** El cupón si aplica a este subtotal; si no, el motivo en palabras de la gente. */
export async function findCouponFor(db: Db, rawCode: string, subtotalCop: number): Promise<Coupon | { error: string }> {
  const code = normalizeCouponCode(rawCode);
  const c = await db.coupon.findUnique({ where: { code } });
  if (!c) return { error: `El cupón ${code} no existe. Revisa que esté bien escrito.` };
  switch (couponStatus(c)) {
    case "inactivo":
      return { error: `El cupón ${code} no está activo.` };
    case "vencido":
      return { error: `El cupón ${code} venció el ${dateFmt.format(c.endsAt!)}.` };
    case "agotado":
      return { error: `El cupón ${code} ya se agotó.` };
    case "programado":
      return { error: `El cupón ${code} empieza a regir el ${dateFmt.format(c.startsAt!)}.` };
  }
  if (c.minSubtotalCop != null && subtotalCop < c.minSubtotalCop) {
    return { error: `El cupón ${code} aplica en compras desde ${formatCop(c.minSubtotalCop)} (sin contar el envío).` };
  }
  return c;
}

/**
 * Cuenta el uso dentro de la transacción del pedido. El UPDATE condicional bloquea la fila del
 * cupón: dos pedidos por el último uso → solo uno gana (igual que el stock). Con la fila ya
 * bloqueada se cuentan los usos de ese WhatsApp, así dos pedidos simultáneos tampoco pasan su tope.
 */
export async function claimCouponTx(tx: Prisma.TransactionClient, c: Coupon, whatsapp: string, subtotalCop: number): Promise<void> {
  const claimed = await tx.$executeRaw`
    UPDATE "Coupon" SET "usedCount" = "usedCount" + 1, "updatedAt" = now()
    WHERE "id" = ${c.id} AND "isActive" = true
      AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
      AND ("startsAt" IS NULL OR "startsAt" <= now())
      AND ("endsAt" IS NULL OR "endsAt" > now())`;
  if (claimed === 0) {
    const again = await findCouponFor(tx, c.code, subtotalCop);
    throw new AppError("CONFLICT", "error" in again ? again.error : `El cupón ${c.code} ya no está disponible.`, { couponCode: c.code });
  }
  if (c.maxUsesPerWhatsapp != null) {
    // Solo pedidos desde que existe el cupón: antes de 0.16.0 se guardaba cualquier código sin aplicarlo.
    const used = await tx.order.count({
      where: { couponCode: c.code, customerWhatsapp: whatsapp, status: { not: "cancelado" }, createdAt: { gte: c.createdAt } },
    });
    if (used >= c.maxUsesPerWhatsapp) {
      throw badRequest(
        c.maxUsesPerWhatsapp === 1
          ? `Ya usaste el cupón ${c.code} con este WhatsApp.`
          : `Ya usaste el cupón ${c.code} ${used} veces con este WhatsApp, que es el máximo.`,
        { couponCode: c.code },
      );
    }
  }
}

/** Pedido cancelado: devuelve su uso al cupón. */
export async function releaseCouponTx(tx: Prisma.TransactionClient, couponCode: string | null, orderCreatedAt: Date): Promise<void> {
  if (!couponCode) return;
  await tx.coupon.updateMany({
    where: { code: couponCode, usedCount: { gt: 0 }, createdAt: { lte: orderCreatedAt } },
    data: { usedCount: { decrement: 1 } },
  });
}
