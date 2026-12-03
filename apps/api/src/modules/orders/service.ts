import { randomInt } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  CartQuote,
  CheckoutResponse,
  OrderTracking,
  PaymentInstructions,
  CartQuoteRequest as CartQuoteRequestSchema,
  CheckoutRequest as CheckoutRequestSchema,
  ShippingZone,
  ShippingZoneId,
} from "@tienda-celu/contracts";
import type { z } from "zod";
import type { Config } from "../../config.ts";
import { AppError, badRequest } from "../../errors.ts";
import { formatCop } from "../../lib/format.ts";
import { normalize } from "../../lib/text.ts";
import { createPaymentAttemptTx, enabledPaymentMethods } from "../payments/service.ts";
import { claimCouponTx, couponDiscount, findCouponFor } from "./coupons.ts";
import { orderInclude, paymentLabel, toOrder, toPublicTracking, toTracking } from "./mappers.ts";

type QuoteInput = z.output<typeof CartQuoteRequestSchema>;
type CheckoutInput = z.output<typeof CheckoutRequestSchema>;
type CartItem = { variantId: string; quantity: number };


/** Alfabeto del código público: sin O/0/I/1 para que se dicte fácil por teléfono. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newOrderCode(): string {
  return "TC-" + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/**
 * Domicilios locales (decisión del usuario, 2026-12-02): no hay envío nacional.
 * shortcut: precios fijos en código; si cambian seguido, pasarlos al panel.
 */
export const SHIPPING_ZONES: (ShippingZone & { places: string[] })[] = [
  { id: "pereira", name: "Pereira (perímetro urbano) y Cuba", priceCop: 5_000, places: ["pereira", "cuba"] },
  { id: "dosquebradas", name: "Dosquebradas y Parque Industrial", priceCop: 10_000, places: ["dosquebradas", "parque industrial"] },
  { id: "cercanias", name: "Galicia, Cerritos y Santa Rosa", priceCop: 15_000, places: ["galicia", "cerritos", "santa rosa", "santa rosa de cabal"] },
];

export const NOT_LOCAL_MESSAGE =
  "Por ahora solo hacemos domicilios en Pereira, Dosquebradas, Cerritos y Santa Rosa. También puedes recoger en la tienda.";

/** Zona elegida, o la que corresponde a la ciudad escrita; undefined si queda fuera. */
export function zoneFor(zone: ShippingZoneId | undefined, city?: string) {
  if (zone) return SHIPPING_ZONES.find((z) => z.id === zone);
  const place = normalize(city ?? "").replace(/\s+/g, " ").trim();
  return SHIPPING_ZONES.find((z) => z.places.includes(place));
}

export function shippingFor(config: Config, subtotalCop: number, zonePriceCop = SHIPPING_ZONES[0]!.priceCop): number {
  if (subtotalCop === 0) return 0;
  return subtotalCop >= config.shipping.freeFromCop ? 0 : zonePriceCop;
}

/** Tope por producto en un pedido: el mismo del contrato por línea, ahora también sumando líneas repetidas. */
export const MAX_UNITS_PER_PRODUCT = 20;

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

/** "Recoger en tienda" solo funciona si la tienda tiene dirección configurada (STORE_ADDRESS). */
export const pickupEnabled = (config: Config) => config.store.address.length > 0;

type UsableTradeIn = { id: string; code: string; finalOfferCop: number; customerWhatsapp: string };

/** Retoma que se puede usar como descuento: oferta aceptada y sin usar en otro pedido. */
async function findTradeInForDiscount(
  db: PrismaClient | Prisma.TransactionClient,
  rawCode: string,
): Promise<UsableTradeIn | { error: string }> {
  const code = rawCode.trim().toUpperCase();
  const t = await db.tradeInRequest.findUnique({ where: { code } });
  if (!t) return { error: `No encontramos la retoma ${code}.` };
  if (t.orderId) return { error: `La retoma ${code} ya se usó en otro pedido.` };
  if (t.status !== "aceptada" || t.finalOfferCop == null) {
    return { error: `La retoma ${code} todavía no tiene una oferta aceptada; cuando la aceptes se descuenta.` };
  }
  return { id: t.id, code: t.code, finalOfferCop: t.finalOfferCop, customerWhatsapp: t.customerWhatsapp };
}

/**
 * Cupón y retoma se suman: primero el cupón (sobre el subtotal de productos), luego la retoma sobre
 * lo que queda. Entre los dos nunca pasan del subtotal; el envío se cobra completo.
 */
const tradeInDiscount = (offerCop: number, subtotalCop: number, couponCop: number) => Math.min(offerCop, subtotalCop - couponCop);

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
    if (item.quantity > MAX_UNITS_PER_PRODUCT) warnings.push(`Máximo ${MAX_UNITS_PER_PRODUCT} unidades de ${v.product.name} (${v.label}) por pedido.`);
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

  const subtotalCop = lines.reduce((s, l) => s + l.lineTotalCop, 0);

  let coupon: CartQuote["coupon"];
  let couponError: string | undefined;
  if (req.couponCode) {
    const c = await findCouponFor(db, req.couponCode, subtotalCop);
    if ("error" in c) warnings.push((couponError = c.error));
    else coupon = { code: c.code, discountCop: couponDiscount(c, subtotalCop) };
  }

  const wantsPickup = req.fulfillmentMethod === "recoger_en_tienda";
  const pickup = wantsPickup && pickupEnabled(config);
  if (wantsPickup && !pickup) warnings.push("Recoger en tienda aún no está disponible; calculamos envío a domicilio.");
  const zone = req.zone || req.city ? zoneFor(req.zone, req.city) : SHIPPING_ZONES[0];
  if (!pickup && !zone) warnings.push(NOT_LOCAL_MESSAGE);
  const shippingCop = pickup || subtotalCop === 0 ? 0 : shippingFor(config, subtotalCop, zone?.priceCop);

  let discountCop = coupon?.discountCop ?? 0;
  if (req.tradeInCode) {
    if (!pickup) warnings.push("Con retoma, el celular nuevo se recoge en la tienda: allí recibimos tu equipo.");
    const t = await findTradeInForDiscount(db, req.tradeInCode);
    if ("error" in t) warnings.push(t.error);
    else discountCop += tradeInDiscount(t.finalOfferCop, subtotalCop, discountCop);
  }
  const totalCop = Math.max(0, subtotalCop + shippingCop - discountCop);
  return { lines, subtotalCop, shippingCop, discountCop, totalCop, warnings, coupon, couponError };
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
export async function checkout(db: PrismaClient, config: Config, req: CheckoutInput, ip?: string): Promise<CheckoutResponse> {
  const enabled = enabledPaymentMethods(config);
  if (!enabled.includes(req.paymentMethod)) {
    throw badRequest(
      `El pago con ${paymentLabel[req.paymentMethod]} aún no está disponible. Elige ${enabled.map((m) => paymentLabel[m].toLowerCase()).join(" o ")}.`,
      { paymentMethod: req.paymentMethod, enabled },
    );
  }
  const pickup = req.fulfillmentMethod === "recoger_en_tienda";
  if (pickup && !pickupEnabled(config)) {
    throw badRequest("Recoger en tienda aún no está disponible. Elige envío a domicilio.", {
      fulfillmentMethod: "recoger_en_tienda",
    });
  }
  let tradeIn: UsableTradeIn | undefined;
  if (req.tradeInCode) {
    if (!pickup) throw badRequest("Con retoma, el celular nuevo se recoge en la tienda: allí recibimos tu equipo.", { fulfillmentMethod: "domicilio" });
    const t = await findTradeInForDiscount(db, req.tradeInCode);
    if ("error" in t) throw badRequest(t.error, { tradeInCode: req.tradeInCode });
    if (t.customerWhatsapp !== req.customer.whatsapp) {
      throw badRequest("La retoma está a nombre de otro WhatsApp. Usa el mismo número con el que la solicitaste.", {
        tradeInCode: req.tradeInCode,
      });
    }
    tradeIn = t;
  }
  // Con recoger en tienda se guarda la dirección de la tienda como destino del pedido.
  const destination = pickup
    ? {
        department: config.store.department,
        city: config.store.city,
        address: config.store.address,
        neighborhood: undefined,
        notes: `Recoge en ${config.store.name}`,
      }
    : req.shipping;
  const zone = pickup ? undefined : zoneFor(req.shipping.zone, req.shipping.city);
  if (!pickup && !zone) throw badRequest(NOT_LOCAL_MESSAGE, { city: req.shipping.city });

  // Orden estable por id: dos transacciones bloquean las filas en el mismo orden (sin deadlocks).
  const items = mergeItems(req.items).toSorted((a, b) => a.variantId.localeCompare(b.variantId));
  const tooMany = items.find((i) => i.quantity > MAX_UNITS_PER_PRODUCT);
  if (tooMany) {
    throw badRequest(`Máximo ${MAX_UNITS_PER_PRODUCT} unidades de un mismo producto por pedido. Para más, escríbenos por WhatsApp.`, {
      variantId: tooMany.variantId,
      max: MAX_UNITS_PER_PRODUCT,
    });
  }

  await assertOrderLimits(db, config, req.customer.whatsapp, ip);

  for (let attempt = 1; ; attempt++) {
    try {
      const { orderId, online } = await db.$transaction(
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
          const shippingCop = pickup ? 0 : shippingFor(config, subtotalCop, zone!.priceCop);
          // Cupón: se valida con los precios de ahora y su uso se cuenta en esta misma transacción.
          let couponCode: string | undefined;
          let couponCop = 0;
          if (req.couponCode) {
            const c = await findCouponFor(tx, req.couponCode, subtotalCop);
            if ("error" in c) throw badRequest(c.error, { couponCode: req.couponCode });
            await claimCouponTx(tx, c, req.customer.whatsapp, subtotalCop);
            couponCode = c.code;
            couponCop = couponDiscount(c, subtotalCop);
          }
          const discountCop = couponCop + (tradeIn ? tradeInDiscount(tradeIn.finalOfferCop, subtotalCop, couponCop) : 0);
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
              fulfillmentMethod: pickup ? "recoger_en_tienda" : "domicilio",
              customerId: customer.id,
              customerName: req.customer.name,
              customerWhatsapp: req.customer.whatsapp,
              customerEmail: req.customer.email,
              department: destination.department,
              city: destination.city,
              address: destination.address,
              neighborhood: destination.neighborhood,
              shippingNotes: destination.notes,
              subtotalCop,
              shippingCop,
              discountCop,
              totalCop: Math.max(0, subtotalCop + shippingCop - discountCop),
              couponCode,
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

          if (tradeIn) {
            // Se reclama con UPDATE condicional: una retoma no se puede usar en dos pedidos.
            const claimed = await tx.$executeRaw`
              UPDATE "TradeInRequest" SET "orderId" = ${order.id}, "updatedAt" = now()
              WHERE "id" = ${tradeIn.id} AND "status" = 'aceptada' AND "orderId" IS NULL`;
            if (claimed === 0) throw new AppError("CONFLICT", `La retoma ${tradeIn.code} ya se usó en otro pedido.`);
            await tx.tradeInStatusChange.create({
              data: { requestId: tradeIn.id, status: "aceptada", note: `Aplicada como descuento en el pedido ${order.code}` },
            });
          }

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
          // Pago en línea: link de Wompi con referencia y plazo; si el total es 0 se revierte todo.
          const online = req.paymentMethod === "wompi" ? await createPaymentAttemptTx(tx, config, order) : undefined;
          return { orderId: order.id, online };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15_000 },
      );

      if (ip) recordOrderFromIp(ip);
      const row = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
      const order = toOrder(row);
      return {
        order,
        payment: online ?? paymentInstructions(config, order.code, order.totalCop, req.paymentMethod as "transferencia" | "contraentrega", pickup),
        whatsappUrl: whatsappUrl(config, order),
      };
    } catch (e) {
      // Choque de código público (1 en ~10⁹): se reintenta con otro código.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 3) continue;
      throw e;
    }
  }
}

const DAY_MS = 24 * 3_600_000;
// shortcut: contador en memoria (se reinicia en cada deploy y no se comparte entre réplicas); pasarlo a la base si la API tiene más de una réplica.
const ordersByIp = new Map<string, number[]>();

function recentOrdersFromIp(ip: string, now = Date.now()): number[] {
  const recent = (ordersByIp.get(ip) ?? []).filter((t) => now - t < DAY_MS);
  if (recent.length) ordersByIp.set(ip, recent);
  else ordersByIp.delete(ip);
  return recent;
}

function recordOrderFromIp(ip: string): void {
  ordersByIp.set(ip, [...recentOrdersFromIp(ip), Date.now()]);
  if (ordersByIp.size > 10_000) for (const key of ordersByIp.keys()) recentOrdersFromIp(key);
}

/**
 * Contra el apartado de inventario con pedidos falsos (revisión de seguridad M1): tope de pedidos
 * `pendiente` por WhatsApp y de pedidos por IP en 24 h. Se revisa antes de tocar el stock.
 */
async function assertOrderLimits(db: PrismaClient, config: Config, whatsapp: string, ip?: string): Promise<void> {
  const { pendingPerWhatsapp, perIpPerDay } = config.orderLimits;
  if (pendingPerWhatsapp > 0) {
    const pending = await db.order.count({ where: { customerWhatsapp: whatsapp, status: "pendiente" } });
    if (pending >= pendingPerWhatsapp) {
      throw new AppError(
        "CONFLICT",
        `Ya tienes ${pending === 1 ? "un pedido pendiente" : `${pending} pedidos pendientes`} con este WhatsApp. Escríbenos por WhatsApp para terminarlo o agregar productos.`,
        { pendingOrders: pending, max: pendingPerWhatsapp },
      );
    }
  }
  if (ip && perIpPerDay > 0 && recentOrdersFromIp(ip).length >= perIpPerDay) {
    throw new AppError("CONFLICT", "Hiciste muchos pedidos hoy desde esta conexión. Escríbenos por WhatsApp y te ayudamos a terminar tu compra.", {
      max: perIpPerDay,
    });
  }
}

function paymentInstructions(
  config: Config,
  code: string,
  totalCop: number,
  method: Exclude<CheckoutInput["paymentMethod"], "wompi" | "mercadopago">,
  pickup = false,
): PaymentInstructions {
  const total = formatCop(totalCop);
  const where = `${config.store.name}, ${config.store.address} (${config.store.city}). ${config.store.hours}.`;
  if (method === "transferencia") {
    const accounts = config.store.transferAccounts
      ? ` Cuentas: ${config.store.transferAccounts}.`
      : " Te enviamos los datos de la cuenta por WhatsApp.";
    const hours = config.orderHold.transferenciaHours;
    const deadline = hours ? ` Te apartamos los productos ${hours} horas: si no recibimos el comprobante en ese plazo, el pedido se cancela solo.` : "";
    return {
      method: "transferencia",
      instructions: `Transfiere ${total} por Nequi o Bre-B a la cuenta de la tienda y envíanos el comprobante por WhatsApp con tu código ${code}.${accounts}${deadline} ${pickup ? `Te avisamos cuando esté listo para recoger en ${where}` : "Despachamos cuando confirmemos el pago."}`,
      uploadProofUrl: `/pedido/${code}`,
    };
  }
  if (pickup) {
    return {
      method: "contraentrega",
      instructions: `Pagas ${total} en la tienda cuando recojas tu pedido: ${where} Te escribimos por WhatsApp cuando esté listo. Lleva tu código ${code}.`,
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
    order.fulfillmentMethod === "recoger_en_tienda"
      ? "Lo recojo en la tienda"
      : `Envío a: ${order.shipping.city}, ${order.shipping.department}`,
    ...(order.couponCode ? [`Cupón: ${order.couponCode}`] : []),
    ...(order.tradeInCode ? [`Retoma aplicada: ${order.tradeInCode}`] : []),
    ...(order.discountCop ? [`Descuento: −${formatCop(order.discountCop)}`] : []),
    `A nombre de: ${order.customer.name}`,
  ].join("\n");
  const base = config.store.whatsappNumber ? `https://wa.me/${config.store.whatsappNumber}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

// ---------------------------------------------------------------------------
// Rastreo (GET /v1/orders/track/:code)
// ---------------------------------------------------------------------------

/** Sin WhatsApp: versión pública. Con WhatsApp: el detalle, solo si coincide con el del pedido. */
export async function trackOrder(db: PrismaClient, rawCode: string, whatsapp?: string): Promise<OrderTracking | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^TC-[A-Z0-9]{6}$/.test(code)) return null;
  const row = await db.order.findUnique({ where: { code }, include: orderInclude });
  if (!row) return null;
  if (whatsapp === undefined) return toPublicTracking(row);
  return row.customerWhatsapp === whatsapp ? toTracking(row) : null;
}
