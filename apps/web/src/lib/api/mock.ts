import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import {
  PhoneModel,
  Product,
  CheckoutRequest as CheckoutRequestSchema,
  CheckoutResponse as CheckoutResponseSchema,
  Order as OrderSchema,
  type CartQuote,
  type CartQuoteRequest,
  type CheckoutRequest,
  type CheckoutResponse,
  type Order,
  type OrderTracking,
  type PaymentProofReceipt,
  type PhoneModelListResponse,
  type ProductListQuery,
  type ProductListResponse,
  ProductListQuery as ProductListQuerySchema,
} from "@tienda-celu/contracts";
import { phoneModels as rawModels, products as rawProducts } from "@tienda-celu/contracts/fixtures";
import { fitsPhoneModel } from "@tienda-celu/contracts/compatibility";
import { formatCop } from "@/lib/format";
import { paymentLabel } from "@/lib/payment";
import { toSummary } from "@/lib/product-helpers";
import { whatsappLink } from "@/lib/whatsapp";
import type { CheckoutResult, Result } from "./types";
import { shippingFor } from "./shipping";
import { mockMarkTradeInUsed, mockStore, mockUsableTradeIn } from "./mock-tradein";

/**
 * Implementación en memoria del contrato, sobre los fixtures.
 * Imita lo que hará apps/api para que el front pueda avanzar sin back.
 */
// Los fixtures no traen `os` (0.3.0): se deduce de la marca, como hace la API.
const models = rawModels.map((m) =>
  PhoneModel.parse({ ...m, os: m.brand.toLowerCase() === "apple" ? "ios" : "android" }),
);
const products = rawProducts.map((p) => Product.parse(p));

/**
 * ¿El producto sirve para ese sistema? Celulares de ese sistema + accesorios que le sirven a algún
 * modelo de ese sistema (misma regla que la API: un universal Lightning no le aparece a Android).
 */
function matchesOs(p: Product, os: "ios" | "android"): boolean {
  const osModels = models.filter((m) => m.os === os);
  if (p.category === "celulares") return osModels.some((m) => m.id === p.phoneModelId);
  return osModels.some((m) => fitsPhoneModel(p, m));
}

export async function listPhoneModels(): Promise<PhoneModelListResponse> {
  return { items: models };
}

/** Minúsculas y sin tildes: "Vidrio Templado" → "vidrio templado". */
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/**
 * Sinónimos de cómo busca la gente (docs/PALABRAS-CLAVE.md) → palabra que sí aparece en el catálogo.
 * El back debería replicar esto en su búsqueda (ver CONTRACT-CHANGELOG, propuestas).
 */
const SYNONYMS: Record<string, string> = {
  estuche: "forro",
  estuches: "forro",
  funda: "forro",
  fundas: "forro",
  carcasa: "forro",
  carcasas: "forro",
  forros: "forro",
  case: "forro",
  cases: "forro",
  mica: "vidrio",
  micas: "vidrio",
  protector: "vidrio",
  vidrios: "vidrio",
  mando: "control",
  joystick: "control",
  controles: "control",
  play: "ps",
  playstation: "ps",
  cargadores: "cargador",
  celulares: "celular",
  usado: "reacondicionado",
  usados: "reacondicionado",
  segunda: "reacondicionado",
  audifonos: "audio",
};
const STOPWORDS = new Set(["de", "para", "el", "la", "los", "las", "un", "una", "con", "y"]);

/** Texto donde se busca: nombre, marca, categoría, tags, descripción, variantes y modelos compatibles. */
function searchText(p: Product): string {
  const modelNames = [p.phoneModelId, ...p.compatibleModelIds]
    .map((id) => models.find((m) => m.id === id))
    .flatMap((m) => (m ? [m.name, ...m.aliases] : []));
  const conditions = p.variants.map((v) => (v.condition.type === "reacondicionado" ? "reacondicionado usado" : "nuevo"));
  return normalize(
    [p.name, p.brand, p.category, p.description, ...p.tags, ...p.variants.map((v) => v.label), ...modelNames, ...conditions]
      .join(" ")
      // "ps5" también debe encontrar "ps 5" y viceversa
      .replace(/([a-z])(\d+)/gi, "$1$2 $1 $2"), // \d+ como la API: "a15" → "a15 a 15"
  );
}

export async function listProducts(query: ProductListQuery = {}): Promise<ProductListResponse> {
  const q = ProductListQuerySchema.parse(query);
  const words = q.q
    ? normalize(q.q)
        .split(/[^a-z0-9]+/)
        .filter((w) => w && !STOPWORDS.has(w))
        .map((w) => SYNONYMS[w] ?? w)
    : [];
  let items = products.filter((p) => {
    if (q.category && p.category !== q.category) return false;
    if (q.brand && p.brand.toLowerCase() !== q.brand.toLowerCase()) return false;
    if (q.quality && p.quality !== q.quality) return false;
    if (q.condition && !p.variants.some((v) => v.condition.type === q.condition)) return false;
    if (q.phoneModelId) {
      const model = models.find((m) => m.id === q.phoneModelId);
      if (!model || !fitsPhoneModel(p, model)) return false;
    }
    if (q.os && !matchesOs(p, q.os)) return false;
    if (q.inStockOnly && !p.variants.some((v) => v.stock > 0)) return false;
    const min = Math.min(...p.variants.map((v) => v.priceCop));
    if (q.minPriceCop !== undefined && min < q.minPriceCop) return false;
    if (q.maxPriceCop !== undefined && min > q.maxPriceCop) return false;
    if (words.length) {
      const haystack = searchText(p);
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  });

  const price = (p: Product) => Math.min(...p.variants.map((v) => v.priceCop));
  if (q.sort === "precio_asc") items = items.toSorted((a, b) => price(a) - price(b));
  if (q.sort === "precio_desc") items = items.toSorted((a, b) => price(b) - price(a));
  if (q.sort === "recientes") items = items.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (q.sort === "relevancia") items = items.toSorted((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

  const start = (q.page - 1) * q.pageSize;
  return {
    items: items.slice(start, start + q.pageSize).map(toSummary),
    page: q.page,
    pageSize: q.pageSize,
    total: items.length,
  };
}

/** Productos completos (para tarjetas con compatibilidad). No existe en la API pública: solo mocks. */
export async function listFullProducts(): Promise<Product[]> {
  return products;
}

export async function getProduct(slug: string): Promise<Product | null> {
  return products.find((p) => p.slug === slug) ?? null;
}

export async function getPhoneModel(slug: string): Promise<PhoneModel | null> {
  return models.find((m) => m.slug === slug) ?? null;
}

// ---------------------------------------------------------------------------
// Pedidos (en memoria del servidor de desarrollo: se pierden al reiniciarlo)
// ---------------------------------------------------------------------------

const orders = new Map<string, Order>();
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin O/0/I/1 para que se dicten fácil

function newOrderCode(): string {
  let code: string;
  do {
    code = "TC-" + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  } while (orders.has(code));
  return code;
}

export async function checkout(input: CheckoutRequest): Promise<CheckoutResult> {
  const req = CheckoutRequestSchema.parse(input);
  const pickup = req.fulfillmentMethod === "recoger_en_tienda";
  if (pickup && !mockStore.pickupEnabled) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Recoger en tienda aún no está disponible. Elige envío a domicilio." } };
  }
  if (req.tradeInCode) {
    const t = mockUsableTradeIn(req.tradeInCode);
    if (!t.ok) return { ok: false, error: { code: "VALIDATION_ERROR", message: t.error } };
    if (t.whatsapp !== req.customer.whatsapp) {
      return {
        ok: false,
        error: { code: "VALIDATION_ERROR", message: "La retoma está a nombre de otro WhatsApp. Usa el mismo número con el que la solicitaste." },
      };
    }
  }
  const quote = await quoteCart({ items: req.items, fulfillmentMethod: req.fulfillmentMethod, tradeInCode: req.tradeInCode });

  if (quote.lines.length !== req.items.length) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Un producto de tu carrito ya no existe. Revisa el carrito." } };
  }
  const short = quote.lines.find((l) => l.quantity > l.available);
  if (short) {
    return {
      ok: false,
      error: {
        code: "OUT_OF_STOCK",
        message:
          short.available === 0
            ? `${short.productName} (${short.variantLabel}) se agotó. Quítalo del carrito para continuar.`
            : `Solo quedan ${short.available} de ${short.productName} (${short.variantLabel}).`,
        details: { variantId: short.variantId, available: short.available },
      },
    };
  }

  const now = new Date().toISOString();
  const order = OrderSchema.parse({
    id: `ord_${randomUUID()}`,
    code: newOrderCode(),
    status: "pendiente",
    items: quote.lines.map((l) => ({
      variantId: l.variantId,
      productName: l.productName,
      variantLabel: l.variantLabel,
      unitPriceCop: l.unitPriceCop,
      quantity: l.quantity,
    })),
    subtotalCop: quote.subtotalCop,
    shippingCop: quote.shippingCop,
    discountCop: quote.discountCop,
    totalCop: quote.totalCop,
    paymentMethod: req.paymentMethod,
    fulfillmentMethod: pickup ? "recoger_en_tienda" : "domicilio",
    tradeInCode: req.tradeInCode,
    customer: req.customer,
    // Con recoger en tienda se guarda la dirección de la tienda (igual que la API).
    shipping: pickup
      ? { department: mockStore.department, city: mockStore.city, address: mockStore.address }
      : req.shipping,
    utm: req.utm,
    statusHistory: [{ status: "pendiente", at: now, note: "Pedido creado en la tienda en línea" }],
    createdAt: now,
  });
  orders.set(order.code, order);
  if (req.tradeInCode) mockMarkTradeInUsed(req.tradeInCode, order.code);

  const total = formatCop(order.totalCop);
  const payment: CheckoutResponse["payment"] =
    req.paymentMethod === "transferencia"
      ? {
          method: "transferencia",
          instructions: `Transfiere ${total} por Nequi o Bre-B a la cuenta de la tienda y envíanos el comprobante por WhatsApp con tu código ${order.code}. Despachamos cuando confirmemos el pago.`,
          uploadProofUrl: `/pedido/${order.code}`,
        }
      : req.paymentMethod === "contraentrega"
        ? {
            method: "contraentrega",
            instructions: `Pagas ${total} en efectivo cuando recibas el pedido. Te escribimos por WhatsApp para confirmar antes de despacharlo.`,
          }
        : { method: req.paymentMethod, redirectUrl: `https://example.com/pago-de-prueba/${order.code}` };

  const lines = order.items.map((i) => `• ${i.quantity} × ${i.productName} (${i.variantLabel})`);
  const whatsappUrl = whatsappLink(
    [
      `¡Hola! Acabo de hacer el pedido *${order.code}* en la tienda en línea.`,
      "",
      ...lines,
      "",
      `*Total: ${total}* · Pago: ${paymentLabel[req.paymentMethod]}`,
      pickup ? "Lo recojo en la tienda" : `Envío a: ${req.shipping.city}, ${req.shipping.department}`,
      ...(req.tradeInCode ? [`Retoma aplicada: ${req.tradeInCode} (−${formatCop(order.discountCop)})`] : []),
      `A nombre de: ${req.customer.name}`,
    ].join("\n"),
  );

  return { ok: true, data: CheckoutResponseSchema.parse({ order, payment, whatsappUrl }) };
}

/** Como la API (0.15.0): solo con el código, sin productos, total, ciudad ni notas. */
export async function trackOrder(code: string): Promise<OrderTracking | null> {
  const o = orders.get(code.toUpperCase());
  if (!o) return null;
  return {
    code: o.code,
    status: o.status,
    statusHistory: o.statusHistory.map((h) => ({ ...h, note: undefined })),
    fulfillmentMethod: o.fulfillmentMethod,
    paymentMethod: o.paymentMethod,
    hasPaymentProof: proofs.has(o.code),
    createdAt: o.createdAt,
    detailHidden: true,
  };
}

/** Con el WhatsApp del pedido: todo. Mismo 404 si el código no existe o el WhatsApp no coincide. */
export async function trackOrderDetail(code: string, whatsapp: string): Promise<Result<OrderTracking>> {
  const o = orders.get(code.toUpperCase());
  if (!o || o.customer.whatsapp !== whatsapp) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Pedido no encontrado." } };
  }
  return {
    ok: true,
    data: {
      code: o.code,
      status: o.status,
      statusHistory: o.statusHistory,
      items: o.items.map(({ productName, variantLabel, quantity }) => ({ productName, variantLabel, quantity })),
      totalCop: o.totalCop,
      city: o.shipping.city,
      fulfillmentMethod: o.fulfillmentMethod,
      paymentMethod: o.paymentMethod,
      hasPaymentProof: proofs.has(o.code),
      createdAt: o.createdAt,
    },
  };
}

// Comprobantes (0.5.0): en el mock solo se guarda que llegó, no el archivo.
const proofs = new Map<string, { at: string; contentType: string; sizeBytes: number }>();

/** Mismas reglas que la API: WhatsApp del pedido, solo transferencia, pendiente o en revisión. */
export async function uploadPaymentProof(
  code: string,
  whatsapp: string,
  file: { type: string; size: number },
): Promise<Result<PaymentProofReceipt>> {
  const o = orders.get(code.toUpperCase());
  if (!o || o.customer.whatsapp !== whatsapp) {
    return { ok: false, error: { code: "NOT_FOUND", message: "No encontramos un pedido con ese código y ese WhatsApp." } };
  }
  if (o.paymentMethod !== "transferencia") {
    return { ok: false, error: { code: "CONFLICT", message: "Este pedido no es por transferencia: no necesita comprobante." } };
  }
  if (o.status !== "pendiente" && o.status !== "pago_en_revision") {
    return { ok: false, error: { code: "CONFLICT", message: "Este pedido ya no espera el pago." } };
  }
  const at = new Date().toISOString();
  proofs.set(o.code, { at, contentType: file.type, sizeBytes: file.size });
  if (o.status === "pendiente") {
    o.status = "pago_en_revision";
    o.statusHistory.push({ status: "pago_en_revision", at, note: "Recibimos tu comprobante; lo estamos revisando." });
  }
  return { ok: true, data: { code: o.code, status: o.status, receivedAt: at } };
}

export async function quoteCart(req: CartQuoteRequest): Promise<CartQuote> {
  const warnings: string[] = [];
  const lines: CartQuote["lines"] = [];

  for (const item of req.items) {
    const product = products.find((p) => p.variants.some((v) => v.id === item.variantId));
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (!product || !variant) {
      warnings.push("Un producto de tu carrito ya no está disponible y lo quitamos.");
      continue;
    }
    if (variant.stock === 0) warnings.push(`${product.name} (${variant.label}) se agotó.`);
    else if (item.quantity > variant.stock)
      warnings.push(`Solo quedan ${variant.stock} de ${product.name} (${variant.label}).`);
    lines.push({
      variantId: variant.id,
      productName: product.name,
      variantLabel: variant.label,
      imageUrl: (variant.images[0] ?? product.images[0]!).url,
      unitPriceCop: variant.priceCop,
      quantity: item.quantity,
      available: variant.stock,
      lineTotalCop: variant.priceCop * item.quantity,
    });
  }

  const subtotalCop = lines.reduce((s, l) => s + l.lineTotalCop, 0);
  if (req.couponCode) warnings.push("Los cupones llegan pronto.");
  // 0.3.0: recoger en tienda → envío $0
  const pickup = req.fulfillmentMethod === "recoger_en_tienda" && mockStore.pickupEnabled;
  const shippingCop = pickup || !lines.length ? 0 : shippingFor(subtotalCop);
  // 0.3.0: retoma aceptada → descuento (la validación del WhatsApp se hace en el checkout)
  let discountCop = 0;
  if (req.tradeInCode) {
    const t = mockUsableTradeIn(req.tradeInCode);
    if (t.ok) discountCop = Math.min(t.value, subtotalCop);
    else warnings.push(t.error);
  }
  return { lines, subtotalCop, shippingCop, discountCop, totalCop: subtotalCop + shippingCop - discountCop, warnings };
}
