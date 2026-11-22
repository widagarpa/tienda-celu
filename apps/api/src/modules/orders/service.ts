import { randomInt } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  CartQuote,
  CheckoutResponse,
  OrderTracking,
  PaymentInstructions,
  CartQuoteRequest as CartQuoteRequestSchema,
  CheckoutRequest as CheckoutRequestSchema,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import type { Config } from "../../config.ts";
import { AppError, badRequest } from "../../errors.ts";
import { formatCop } from "../../lib/format.ts";
import { orderInclude, paymentLabel, toOrder, toTracking } from "./mappers.ts";

type QuoteInput = z.output<typeof CartQuoteRequestSchema>;
type CheckoutInput = z.output<typeof CheckoutRequestSchema>;
type CartItem = { variantId: string; quantity: number };

/** Medios activos. Las pasarelas llegan con API-11 cuando el negocio tenga la cuenta (BIZ-05). */
export const ENABLED_PAYMENT_METHODS = ["transferencia", "contraentrega"] as const;

/** Alfabeto del código público: sin O/0/I/1 para que se dicte fácil por teléfono. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newOrderCode(): string {
  return "TC-" + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function shippingFor(config: Config, subtotalCop: number): number {
  if (subtotalCop === 0) return 0;
  return subtotalCop >= config.shipping.freeFromCop ? 0 : config.shipping.flatCop;
}

/** Une líneas repetidas de la misma variante. */
function mergeItems(items: CartItem[]): CartItem[] {
  const map = new Map<string, number>();
  for (const i of items) map.set(i.variantId, (map.get(i.variantId) ?? 0) + i.quantity);
  return [...map].map(([variantId, quantity]) => ({ variantId, quantity }));
}

const variantForCartInclude = {
  images: { orderBy: { position: "asc" }, take: 1 },
  product: { include: { images: { where: { variantId: null }, orderBy: { position: "asc" }, take: 1 } } },
} satisfies Prisma.VariantInclude;

type VariantForCart = Prisma.VariantGetPayload<{ include: typeof variantForCartInclude }>;

const isSellable = (v: VariantForCart) => v.isActive && v.product.isActive;
const imageUrl = (v: VariantForCart) =>
  v.images[0]?.url ?? v.product.images[0]?.url ?? "https://placehold.co/800x800/png?text=Tienda+Cel";

// ---------------------------------------------------------------------------
// Cotización (POST /v1/cart/quote)
// ---------------------------------------------------------------------------

export async function quoteCart(db: PrismaClient, config: Config, req: QuoteInput): Promise<CartQuote> {
  const items = mergeItems(req.items);
  const variants = await db.variant.findMany({
    where: { id: { in: items.map((i) => i.variantId) } },
    include: variantForCartInclude,
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const warnings: string[] = [];
  const lines: CartQuote["lines"] = [];

  for (const item of items) {
    const v = byId.get(item.variantId);
    if (!v || !isSellable(v)) {
      warnings.push("Un producto de tu carrito ya no está disponible y lo quitamos.");
      continue;
    }
    if (v.stock === 0) warnings.push(`${v.product.name} (${v.label}) se agotó.`);
    else if (item.quantity > v.stock) warnings.push(`Solo quedan ${v.stock} de ${v.product.name} (${v.label}).`);
    lines.push({
      variantId: v.id,
      productName: v.product.name,
      variantLabel: v.label,
      imageUrl: imageUrl(v),
      unitPriceCop: v.priceCop,
      quantity: item.quantity,
      available: v.stock,
      lineTotalCop: v.priceCop * item.quantity,
    });
  }

  if (req.couponCode) warnings.push("Los cupones llegan pronto.");
  const subtotalCop = lines.reduce((s, l) => s + l.lineTotalCop, 0);
  const shippingCop = shippingFor(config, subtotalCop);
  return { lines, subtotalCop, shippingCop, discountCop: 0, totalCop: subtotalCop + shippingCop, warnings };
}

// ---------------------------------------------------------------------------
// Checkout (POST /v1/checkout)
// ---------------------------------------------------------------------------

function outOfStock(productName: string, label: string, variantId: string, available: number): AppError {
  return new AppError(
    "OUT_OF_STOCK",
    available === 0
      ? `${productName} (${label}) se agotó. Quítalo del carrito para continuar.`
      : `Solo quedan ${available} de ${productName} (${label}).`,
    { variantId, available },
  );
}

/**
 * Crea el pedido en UNA transacción:
 * 1. lee precios actuales (el precio queda congelado en el pedido),
 * 2. descuenta stock con un UPDATE condicional `stock >= cantidad` por variante (atómico:
 *    dos compras simultáneas de la última unidad → solo una gana, la otra recibe 409),
 * 3. registra cliente, pedido, historial y movimientos de inventario.
 * Si algo falla, Postgres revierte todo (incluido el stock ya descontado).
 */
export async function checkout(db: PrismaClient, config: Config, req: CheckoutInput): Promise<CheckoutResponse> {
  if (!(ENABLED_PAYMENT_METHODS as readonly string[]).includes(req.paymentMethod)) {
    throw badRequest(
      `El pago con ${paymentLabel[req.paymentMethod]} aún no está disponible. Elige transferencia o contraentrega.`,
      { paymentMethod: req.paymentMethod, enabled: ENABLED_PAYMENT_METHODS },
    );
  }
  // Orden estable por id: dos transacciones bloquean las filas en el mismo orden (sin deadlocks).
  const items = mergeItems(req.items).toSorted((a, b) => a.variantId.localeCompare(b.variantId));

  for (let attempt = 1; ; attempt++) {
    try {
      const orderId = await db.$transaction(
        async (tx) => {
          const variants = await tx.variant.findMany({
            where: { id: { in: items.map((i) => i.variantId) } },
            include: variantForCartInclude,
          });
          const byId = new Map(variants.map((v) => [v.id, v]));
          for (const item of items) {
            const v = byId.get(item.variantId);
            if (!v || !isSellable(v)) {
              throw new AppError("NOT_FOUND", "Un producto de tu carrito ya no existe. Revisa el carrito.", {
                variantId: item.variantId,
              });
            }
          }

          for (const item of items) {
            const v = byId.get(item.variantId)!;
            // Un solo UPDATE condicional: Postgres bloquea la fila y reevalúa `stock >= cantidad`
            // con el valor ya confirmado por otra compra concurrente.
            const updated = await tx.$executeRaw`
              UPDATE "Variant" SET "stock" = "stock" - ${item.quantity}, "updatedAt" = now()
              WHERE "id" = ${v.id} AND "isActive" = true AND "stock" >= ${item.quantity}`;
            if (updated === 0) {
              const current = await tx.variant.findUnique({ where: { id: v.id }, select: { stock: true } });
              throw outOfStock(v.product.name, v.label, v.id, current?.stock ?? 0);
            }
          }

          const subtotalCop = items.reduce((s, i) => s + byId.get(i.variantId)!.priceCop * i.quantity, 0);
          const shippingCop = shippingFor(config, subtotalCop);
          const customer = await tx.customer.upsert({
            where: { whatsapp: req.customer.whatsapp },
            create: { whatsapp: req.customer.whatsapp, name: req.customer.name, email: req.customer.email },
            update: { name: req.customer.name, ...(req.customer.email ? { email: req.customer.email } : {}) },
          });

          const order = await tx.order.create({
            data: {
              code: newOrderCode(),
              status: "pendiente",
              paymentMethod: req.paymentMethod,
              customerId: customer.id,
              customerName: req.customer.name,
              customerWhatsapp: req.customer.whatsapp,
              customerEmail: req.customer.email,
              department: req.shipping.department,
              city: req.shipping.city,
              address: req.shipping.address,
              neighborhood: req.shipping.neighborhood,
              shippingNotes: req.shipping.notes,
              subtotalCop,
              shippingCop,
              discountCop: 0,
              totalCop: subtotalCop + shippingCop,
              couponCode: req.couponCode,
              utm: req.utm ?? Prisma.DbNull,
              items: {
                create: items.map((i) => {
                  const v = byId.get(i.variantId)!;
                  return {
                    variantId: v.id,
                    sku: v.sku,
                    productName: v.product.name,
                    variantLabel: v.label,
                    unitPriceCop: v.priceCop,
                    quantity: i.quantity,
                  };
                }),
              },
              statusHistory: { create: { status: "pendiente", note: "Pedido creado en la tienda en línea" } },
            },
          });

          const after = await tx.variant.findMany({
            where: { id: { in: items.map((i) => i.variantId) } },
            select: { id: true, stock: true },
          });
          await tx.inventoryMovement.createMany({
            data: items.map((i) => ({
              variantId: i.variantId,
              delta: -i.quantity,
              stockAfter: after.find((a) => a.id === i.variantId)?.stock ?? 0,
              reason: "venta" as const,
              orderId: order.id,
              note: order.code,
            })),
          });
          return order.id;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15_000 },
      );

      const row = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
      const order = toOrder(row);
      return { order, payment: paymentInstructions(config, order.code, order.totalCop, req.paymentMethod), whatsappUrl: whatsappUrl(config, order) };
    } catch (e) {
      // Choque de código público (1 en ~10⁹): se reintenta con otro código.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 3) continue;
      throw e;
    }
  }
}

function paymentInstructions(
  config: Config,
  code: string,
  totalCop: number,
  method: CheckoutInput["paymentMethod"],
): PaymentInstructions {
  const total = formatCop(totalCop);
  if (method === "transferencia") {
    const accounts = config.store.transferAccounts
      ? ` Cuentas: ${config.store.transferAccounts}.`
      : " Te enviamos los datos de la cuenta por WhatsApp.";
    return {
      method: "transferencia",
      instructions: `Transfiere ${total} por Nequi o Bre-B a la cuenta de la tienda y envíanos el comprobante por WhatsApp con tu código ${code}.${accounts} Despachamos cuando confirmemos el pago.`,
      uploadProofUrl: `/pedido/${code}`,
    };
  }
  return {
    method: "contraentrega",
    instructions: `Pagas ${total} en efectivo cuando recibas el pedido. Te escribimos por WhatsApp para confirmar antes de despacharlo.`,
  };
}

/** Link wa.me con el resumen del pedido. Sin número configurado, wa.me deja elegir el contacto. */
function whatsappUrl(config: Config, order: CheckoutResponse["order"]): string {
  const lines = order.items.map((i) => `• ${i.quantity} × ${i.productName} (${i.variantLabel})`);
  const text = [
    `¡Hola! Acabo de hacer el pedido *${order.code}* en la tienda en línea.`,
    "",
    ...lines,
    "",
    `*Total: ${formatCop(order.totalCop)}* · Pago: ${paymentLabel[order.paymentMethod]}`,
    `Envío a: ${order.shipping.city}, ${order.shipping.department}`,
    `A nombre de: ${order.customer.name}`,
  ].join("\n");
  const base = config.store.whatsappNumber ? `https://wa.me/${config.store.whatsappNumber}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

// ---------------------------------------------------------------------------
// Rastreo (GET /v1/orders/track/:code)
// ---------------------------------------------------------------------------

export async function trackOrder(db: PrismaClient, rawCode: string): Promise<OrderTracking | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^TC-[A-Z0-9]{6}$/.test(code)) return null;
  const row = await db.order.findUnique({ where: { code }, include: orderInclude });
  return row ? toTracking(row) : null;
}
