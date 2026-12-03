import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ChatRequest,
  ChatStreamEvent,
  CheckoutRequest,
  ColombianMobile,
  PhoneModel,
  Product,
  ProductListQuery,
  buildPath,
  endpoints,
} from "../src/index.ts";
import { phoneModels, products } from "../src/fixtures.ts";

test("los fixtures cumplen el contrato", () => {
  for (const m of phoneModels) PhoneModel.parse(m);
  for (const p of products) Product.parse(p);
});

test("los accesorios de los fixtures apuntan a modelos existentes", () => {
  const ids = new Set(phoneModels.map((m) => m.id));
  for (const p of products) {
    for (const id of p.compatibleModelIds ?? []) assert.ok(ids.has(id), `${p.slug} → ${id}`);
    if (p.phoneModelId) assert.ok(ids.has(p.phoneModelId), `${p.slug} → ${p.phoneModelId}`);
  }
});

test("reacondicionado exige grado y batería", () => {
  const base = products[0]!.variants[0]!;
  const bad = { ...base, condition: { type: "reacondicionado", grade: "A" } };
  assert.equal(Product.shape.variants.element.safeParse(bad).success, false);
});

test("WhatsApp colombiano se normaliza", () => {
  assert.equal(ColombianMobile.parse("+57 300 123 4567"), "3001234567");
  assert.equal(ColombianMobile.parse("57-3001234567"), "3001234567");
  assert.equal(ColombianMobile.safeParse("6012345678").success, false); // fijo, no celular
  assert.equal(ColombianMobile.safeParse("300123").success, false);
});

test("la query de catálogo convierte texto a números y aplica defaults", () => {
  const q = ProductListQuery.parse({ page: "2", minPriceCop: "10000", category: "forros" });
  assert.equal(q.page, 2);
  assert.equal(q.pageSize, 24);
  assert.equal(q.minPriceCop, 10000);
  assert.equal(q.sort, "relevancia");
});

test("checkout válido y checkout sin aceptar términos", () => {
  const ok = {
    customer: { name: "Laura Gómez", whatsapp: "300 123 4567" },
    shipping: { department: "Antioquia", city: "Medellín", address: "Calle 10 # 43-20" },
    items: [{ variantId: "var_vidrio9d_ip13", quantity: 2 }],
    paymentMethod: "contraentrega",
    acceptsTerms: true,
  };
  assert.equal(CheckoutRequest.parse(ok).customer.whatsapp, "3001234567");
  assert.equal(CheckoutRequest.safeParse({ ...ok, acceptsTerms: false }).success, false);
});

test("chat: el último mensaje debe ser del usuario", () => {
  const ok = { sessionId: "abcdefgh12", messages: [{ role: "user", content: "¿Tienen vidrio para iPhone 13?" }] };
  assert.equal(ChatRequest.safeParse(ok).success, true);
  const bad = { ...ok, messages: [...ok.messages, { role: "assistant", content: "Sí" }] };
  assert.equal(ChatRequest.safeParse(bad).success, false);
  assert.equal(ChatStreamEvent.safeParse({ type: "text", delta: "Hola" }).success, true);
});

test("buildPath rellena parámetros y falla si falta uno", () => {
  assert.equal(buildPath(endpoints.getProduct.path, { slug: "control-ps5" }), "/v1/products/control-ps5");
  assert.throws(() => buildPath(endpoints.trackOrder.path));
});

test("0.2.0: ProductSummary acepta phoneModelId y compatibleModelIds opcionales", async () => {
  const { ProductSummary } = await import("../src/index.ts");
  const base = {
    id: "p1",
    slug: "forro-x",
    name: "Forro",
    category: "forros",
    brand: "Genérico",
    imageUrl: "https://placehold.co/1.png",
    minPriceCop: 25000,
    inStock: true,
    conditions: ["nuevo"],
    isFeatured: false,
  };
  assert.equal(ProductSummary.safeParse(base).success, true); // sigue siendo retrocompatible
  assert.equal(ProductSummary.safeParse({ ...base, compatibleModelIds: ["pm_iphone13"] }).success, true);
});

test("admin: login normaliza el correo y los booleanos de query se leen bien", async () => {
  const { AdminLoginRequest, InventoryQuery, AdminProductUpdate, adminEndpoints } = await import("../src/index.ts");
  assert.equal(AdminLoginRequest.parse({ email: "  Admin@Tienda.CO ", password: "x" }).email, "admin@tienda.co");
  assert.equal(InventoryQuery.parse({ lowStockOnly: "false" }).lowStockOnly, false);
  assert.equal(InventoryQuery.parse({ lowStockOnly: "true" }).lowStockOnly, true);
  // PATCH parcial: lo que no llega no aparece (no se pisa con defaults)
  assert.deepEqual(AdminProductUpdate.parse({ name: "Nuevo nombre" }), { name: "Nuevo nombre" });
  for (const e of Object.values(adminEndpoints)) assert.match(e.path, /^\/v1\/admin\//);
});

test("0.3.0: retoma, entrega y filtro por sistema operativo", async () => {
  const c = await import("../src/index.ts");
  assert.equal(c.ProductListQuery.parse({ os: "android" }).os, "android");
  assert.equal(c.ProductListQuery.safeParse({ os: "windows" }).success, false);
  // Retrocompatible: un checkout de 0.2.0 sigue siendo válido.
  const base = {
    customer: { name: "Laura Gómez", whatsapp: "3001234567" },
    shipping: { department: "Antioquia", city: "Medellín", address: "Calle 10 # 43-20" },
    items: [{ variantId: "v1", quantity: 1 }],
    paymentMethod: "contraentrega",
    acceptsTerms: true,
  };
  assert.equal(c.CheckoutRequest.safeParse(base).success, true);
  assert.equal(c.CheckoutRequest.parse({ ...base, fulfillmentMethod: "recoger_en_tienda" }).fulfillmentMethod, "recoger_en_tienda");

  const answers = { turnsOn: true, screen: "perfecta", body: "marcas_leves", biometricsWork: true, camerasWork: true, accountRemoved: true };
  const form = {
    phoneModelId: "pm_iphone11",
    storageGb: 64,
    answers,
    customer: { name: "Andrés", whatsapp: "+57 315 000 1122" },
    valuationMode: "en_tienda",
    handover: "en_tienda",
    preferredDate: "2026-11-25",
    acceptsTerms: true,
  };
  assert.equal(c.TradeInCreateRequest.parse(form).customer.whatsapp, "3150001122");
  assert.equal(c.TradeInCreateRequest.safeParse({ ...form, imei: "123" }).success, false);
  assert.equal(c.TradeInCreateRequest.safeParse({ ...form, answers: { ...answers, screen: "rajada" } }).success, false);
  for (const e of Object.values(c.tradeInEndpoints)) assert.match(e.path, /^\/v1\//);
});

test("0.5.0: pagos en línea (Wompi) opcionales y retrocompatibles", async () => {
  const c = await import("../src/index.ts");
  const ev = {
    event: "transaction.updated",
    data: { transaction: { id: "1", reference: "TC-ABC234-1", status: "APPROVED", amount_in_cents: 100 } },
    environment: "test",
    signature: { properties: ["transaction.id"], checksum: "X" },
    timestamp: 1700000000,
    campo_nuevo_de_wompi: true,
  };
  assert.equal(c.WompiEvent.safeParse(ev).success, true); // acepta campos nuevos
  assert.equal(c.PaymentSummary.safeParse({ provider: "wompi", status: "DECLINED", expiresAt: "2026-11-22T10:00:00.000Z" }).success, true);
  assert.equal(c.RetryPaymentRequest.parse({ whatsapp: "+57 300 123 4567" }).whatsapp, "3001234567");
  for (const e of Object.values(c.paymentEndpoints)) assert.match(e.path, /^\/v1\//);
});

test("(0.6.0) comprobante de pago: campos y respuesta", async () => {
  const { PaymentProofFields, PaymentProofReceipt, PaymentProofMime, PAYMENT_PROOF_MAX_BYTES, OrderTracking } = await import("../src/index.ts");
  assert.equal(PaymentProofFields.parse({ whatsapp: "+57 300 123 4567" }).whatsapp, "3001234567");
  assert.equal(PaymentProofFields.safeParse({ whatsapp: "123" }).success, false);
  assert.equal(PaymentProofMime.safeParse("image/gif").success, false);
  assert.equal(PAYMENT_PROOF_MAX_BYTES, 5 * 1024 * 1024);
  PaymentProofReceipt.parse({ code: "TC-ABC234", status: "pago_en_revision", receivedAt: "2026-11-22T10:00:00-05:00" });
  // retrocompatible: el rastreo sin los campos nuevos sigue siendo válido
  OrderTracking.parse({
    code: "TC-ABC234",
    status: "pendiente",
    statusHistory: [],
    items: [],
    totalCop: 1000,
    city: "Pereira",
    createdAt: "2026-11-22T10:00:00-05:00",
  });
  assert.equal(buildPath(endpoints.uploadPaymentProof.path, { code: "TC-ABC234" }), "/v1/orders/TC-ABC234/payment-proof");
});

test("(0.7.0) regla de retoma: 65 % perfecto, 30 % no se compra, más de 55 % sí", async () => {
  const { priceTradeIn, DEFAULT_TRADE_IN_PRICING, TradeInPricingRules, TradeInAnswers, isValidImei } = await import("../src/index.ts");
  TradeInPricingRules.parse(DEFAULT_TRADE_IN_PRICING);
  const perfect = TradeInAnswers.parse({
    turnsOn: true, screen: "perfecta", body: "perfecto", batteryHealth: 95,
    biometricsWork: true, camerasWork: true, accountRemoved: true, hasBox: true, hasCharger: true,
  });
  const nuevo = 2_000_000;
  const p = priceTradeIn(nuevo, perfect);
  assert.equal(p.percentOfNew, 65);
  assert.equal(p.estimateCop, 1_300_000);
  assert.equal(p.verdict, "comprable");

  // rayones marcados (8) + batería 82 % (6) = 14 → 51 %: revisión en tienda
  const mid = priceTradeIn(nuevo, { ...perfect, screen: "rayones_marcados", batteryHealth: 82 });
  assert.equal(mid.percentOfNew, 51);
  assert.equal(mid.verdict, "revision_en_tienda");

  // pantalla rota (20) + reparación de placa (15) = 35 → 30 %: no se compra
  const bad = priceTradeIn(nuevo, { ...perfect, screen: "rota", repairs: ["placa"] });
  assert.equal(bad.percentOfNew, 30);
  assert.equal(bad.verdict, "no_comprable");
  assert.equal(bad.estimateCop, 0);

  assert.equal(priceTradeIn(nuevo, { ...perfect, turnsOn: false }).verdict, "revision_en_tienda");
  assert.equal(isValidImei("490154203237518"), true);
  assert.equal(isValidImei("490154203237519"), false);
  assert.equal(isValidImei("12345"), false);
});

test("(0.8.0) IP real del cliente: firma HMAC-SHA256 de '<ip>.<ts>' en hexadecimal", async () => {
  const { createHmac } = await import("node:crypto");
  const { signClientIp, clientIpHeaders, CLIENT_IP_HEADER, CLIENT_IP_SIG_HEADER, CLIENT_IP_TS_HEADER } = await import("../src/index.ts");
  const sig = await signClientIp("181.52.10.7", 1_700_000_000, "secreto");
  assert.equal(sig, createHmac("sha256", "secreto").update("181.52.10.7.1700000000").digest("hex"));
  const h = await clientIpHeaders("181.52.10.7", "secreto", 1_700_000_000_000);
  assert.deepEqual(Object.keys(h).toSorted(), [CLIENT_IP_HEADER, CLIENT_IP_SIG_HEADER, CLIENT_IP_TS_HEADER].toSorted());
  assert.equal(h[CLIENT_IP_TS_HEADER], "1700000000");
  assert.equal(h[CLIENT_IP_SIG_HEADER], sig);
});

test("(0.9.0) ProductSummary acepta variantes livianas opcionales (tarjetas sin pedir el detalle)", async () => {
  const { ProductSummary, VariantSummary } = await import("../src/index.ts");
  const p = products.find((x) => x.variants.some((v) => v.condition.type === "reacondicionado"))!;
  const base = {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    brand: p.brand,
    imageUrl: p.images[0]!.url,
    minPriceCop: Math.min(...p.variants.map((v) => v.priceCop)),
    inStock: true,
    conditions: ["reacondicionado"],
    isFeatured: false,
  };
  assert.equal(ProductSummary.safeParse(base).success, true); // sin variants: sigue siendo retrocompatible

  // Una variante del detalle se reduce a su resumen: sin sku/atributos/fotos, con grado y batería
  const light = p.variants.map((v) => VariantSummary.parse(v));
  const allowed = ["id", "label", "priceCop", "compareAtPriceCop", "stock", "condition"];
  for (const v of light) assert.deepEqual(Object.keys(v).filter((k) => !allowed.includes(k)), []);
  assert.deepEqual(light[0]!.condition, p.variants[0]!.condition);

  const parsed = ProductSummary.parse({ ...base, variants: light });
  assert.equal(parsed.variants?.length, p.variants.length);
  // Si llega, trae al menos una variante (un producto visible siempre tiene una activa)
  assert.equal(ProductSummary.safeParse({ ...base, variants: [] }).success, false);
});

test("(0.10.0) compatibilidad por conector: un cable USB-C no le sirve a un iPhone 14", async () => {
  const { fitsPhoneModel, Connector, PhoneModel: PM, Product: P } = await import("../src/index.ts");
  const ip14 = { id: "pm_iphone14", connector: "lightning" } as const;
  const ip15 = { id: "pm_iphone15", connector: "usb_c" } as const;
  const sinDato = { id: "pm_nuevo" };
  const cableC = { category: "cargadores", compatibleModelIds: [], connector: "usb_c" } as const;
  const powerBank = { category: "cargadores", compatibleModelIds: [] } as const;
  const cargadorLightning = { category: "cargadores", compatibleModelIds: ["pm_iphone14"], connector: "lightning" } as const;

  assert.equal(fitsPhoneModel(cableC, ip14), false);
  assert.equal(fitsPhoneModel(cableC, ip15), true);
  assert.equal(fitsPhoneModel(cableC, sinDato), false); // sin conector conocido, solo lo que no depende de uno
  assert.equal(fitsPhoneModel(powerBank, sinDato), true);
  assert.equal(fitsPhoneModel(powerBank, ip14), true);
  // La lista explícita manda
  assert.equal(fitsPhoneModel(cargadorLightning, ip14), true);
  assert.equal(fitsPhoneModel(cargadorLightning, ip15), false);
  // Gaming no es universal; el celular le sirve a su modelo
  assert.equal(fitsPhoneModel({ category: "gaming", compatibleModelIds: [] }, ip14), false);
  assert.equal(fitsPhoneModel({ category: "celulares", phoneModelId: "pm_iphone14" }, ip14), true);
  // Retrocompatible: sin compatibleModelIds (resumen de una API anterior) se trata como lista vacía
  assert.equal(fitsPhoneModel({ category: "audio" }, ip14), true);

  assert.deepEqual(Connector.options, ["lightning", "usb_c", "micro_usb"]);
  assert.equal(PM.safeParse({ ...phoneModels[0], connector: "usb-c" }).success, false); // la clave es usb_c
  // Los fixtures traen los conectores y la regla funciona con ellos
  const byId = new Map(phoneModels.map((m) => [m.id, PM.parse(m)]));
  const cargador25w = P.parse(products.find((p) => p.id === "prd_cargador_25w_tipoc"));
  assert.equal(fitsPhoneModel(cargador25w, byId.get("pm_iphone15")!), true);
  assert.equal(fitsPhoneModel(cargador25w, byId.get("pm_iphone13")!), false);
});

test("(0.10.0) búsquedas sin resultados: sugerencias opcionales y registro para el panel", async () => {
  const { ProductListResponse, SearchMiss, SearchMissListQuery, adminEndpoints } = await import("../src/index.ts");
  const summary = {
    id: "p1",
    slug: "forro-x",
    name: "Forro",
    category: "forros",
    brand: "Genérico",
    imageUrl: "https://placehold.co/1.png",
    minPriceCop: 25000,
    inStock: true,
    conditions: ["nuevo"],
    isFeatured: false,
  };
  const empty = { items: [], page: 1, pageSize: 24, total: 0 };
  assert.equal(ProductListResponse.safeParse(empty).success, true); // sin suggestions: retrocompatible
  assert.equal(ProductListResponse.parse({ ...empty, suggestions: [summary] }).suggestions?.length, 1);
  assert.equal(ProductListResponse.safeParse({ ...empty, suggestions: Array(9).fill(summary) }).success, false);

  const miss = SearchMiss.parse({
    query: "forro iphone 14",
    example: "funda iPhone 14",
    phoneModelId: "pm_iphone14",
    phoneModelName: "iPhone 14",
    count: 3,
    firstSearchedAt: "2026-11-20T15:00:00.000Z",
    lastSearchedAt: "2026-11-23T15:00:00.000Z",
  });
  assert.equal(miss.count, 3);
  assert.deepEqual(SearchMissListQuery.parse({}), { days: 30, limit: 50 });
  assert.deepEqual(SearchMissListQuery.parse({ days: "7", limit: "10" }), { days: 7, limit: 10 });
  assert.equal(SearchMissListQuery.safeParse({ days: "0" }).success, false);
  assert.equal(adminEndpoints.listSearchMisses.path, "/v1/admin/search-misses");
});

test("(0.11.0) fotos de producto: link subido, tipos y estado", async () => {
  const { UploadedImage, UploadStatus, ProductImageMime, PRODUCT_IMAGE_MAX_BYTES, PAYMENT_PROOF_MAX_BYTES, adminEndpoints } = await import("../src/index.ts");
  const ok = { url: "https://res.cloudinary.com/demo/image/upload/v1/tienda-celu/productos/a.jpg", width: 1200, height: 900, bytes: 180_000 };
  assert.deepEqual(UploadedImage.parse(ok), ok);
  assert.equal(UploadedImage.safeParse({ ...ok, url: "no-es-un-link" }).success, false);
  assert.deepEqual(UploadStatus.parse({ productImages: false }), { productImages: false });
  assert.deepEqual(ProductImageMime.options, ["image/jpeg", "image/png", "image/webp"]);
  assert.ok(PRODUCT_IMAGE_MAX_BYTES > PAYMENT_PROOF_MAX_BYTES);
  assert.equal(adminEndpoints.uploadProductImage.path, "/v1/admin/uploads/product-image");
  assert.equal(adminEndpoints.uploadProductImage.role, "admin");
});

test("(0.11.0) estado de las fotos: verificación de llaves y motivo, ambos opcionales", async () => {
  const { UploadStatus, UploadStatusQuery } = await import("../src/index.ts");
  assert.deepEqual(UploadStatus.parse({ productImages: true, verified: false, reason: "Cloudinary rechazó las llaves" }), {
    productImages: true,
    verified: false,
    reason: "Cloudinary rechazó las llaves",
  });
  assert.deepEqual(UploadStatusQuery.parse({ check: "true" }), { check: true });
  assert.deepEqual(UploadStatusQuery.parse({}), {});
});

test("(0.12.0) fotos rápidas: link de Cloudinary del tamaño justo; los demás links quedan igual", async () => {
  const { cloudinaryImageUrl, cloudinaryLoader, isCloudinaryUrl, PRODUCT_IMAGE_MAX_PX } = await import("../src/index.ts");
  const url = "https://res.cloudinary.com/tienda-celu/image/upload/v1732400000/tienda-celu/productos/abc123.jpg";
  assert.equal(
    cloudinaryImageUrl(url, { width: 540 }),
    "https://res.cloudinary.com/tienda-celu/image/upload/f_auto,q_auto,c_limit,w_540/v1732400000/tienda-celu/productos/abc123.jpg",
  );
  // Con la forma del loader de next/image; la calidad explícita se respeta y se acota
  assert.equal(cloudinaryLoader({ src: url, width: 1080, quality: 70 }), url.replace("/upload/", "/upload/f_auto,q_70,c_limit,w_1080/"));
  assert.match(cloudinaryImageUrl(url, { width: 270.6, quality: 500 }), /\/f_auto,q_100,c_limit,w_271\//);
  // Fuera de Cloudinary (o no es una foto subida) no se toca
  for (const other of [
    "https://placehold.co/800x800/png?text=Forro",
    "https://ejemplo.com/res.cloudinary.com/x/image/upload/a.jpg",
    "https://res.cloudinary.com/tienda-celu/video/upload/v1/clip.mp4",
  ]) {
    assert.equal(cloudinaryImageUrl(other, { width: 540 }), other);
    assert.equal(isCloudinaryUrl(other), false);
  }
  assert.equal(isCloudinaryUrl(url), true);
  assert.equal(PRODUCT_IMAGE_MAX_PX, 1600);
});

test("(0.14.0) categorías nuevas y subcategoría opcional, validada contra la lista de su categoría", async () => {
  const c = await import("../src/index.ts");
  const sub = await import("../src/subcategories.ts"); // entrada sin zod para el navegador
  for (const k of ["tablets", "computadores", "relojes", "movilidad", "otros"]) assert.equal(c.Category.parse(k), k);

  // Todas las categorías tienen su lista (vacía en forros y vidrios); claves de slug, sin repetir en la categoría
  assert.deepEqual(Object.keys(sub.SUBCATEGORIES).sort(), [...c.Category.options].sort());
  for (const [category, list] of Object.entries(sub.SUBCATEGORIES)) {
    const keys = list.map((s) => s.key);
    assert.equal(new Set(keys).size, keys.length, category);
    for (const s of list) {
      assert.ok(c.Slug.safeParse(s.key).success, s.key);
      assert.ok(s.label.length > 0);
    }
  }
  assert.equal(sub.isSubcategoryOf("cargadores", "power-banks"), true);
  assert.equal(sub.isSubcategoryOf("audio", "power-banks"), false);
  assert.equal(sub.isSubcategoryOf("celulares", sub.BASIC_PHONES_SUBCATEGORY), true);
  assert.equal(sub.subcategoryLabel("tablets", "ipad"), "iPad");
  assert.equal(sub.subcategoryLabel("tablets", "una-nueva"), "una-nueva"); // una clave nueva no rompe

  // Opcional en lo que responde la API; null la quita al editar; la query la acepta como slug
  const summary = { ...c.ProductSummary.parse({
    id: "p1", slug: "ipad-11", name: "iPad 11", category: "tablets", brand: "Apple", imageUrl: "https://x.co/i.png",
    minPriceCop: 1_900_000, inStock: true, conditions: ["nuevo"], isFeatured: false,
  }) };
  assert.equal(summary.subcategory, undefined);
  assert.equal(c.ProductSummary.parse({ ...summary, subcategory: "ipad" }).subcategory, "ipad");
  assert.equal(c.AdminProductUpdate.parse({ subcategory: null }).subcategory, null);
  assert.equal(c.AdminProductUpdate.safeParse({ subcategory: "Power Banks" }).success, false);
  assert.equal(c.ProductListQuery.parse({ category: "cargadores", subcategory: "power-banks" }).subcategory, "power-banks");
});

test("(0.14.0) un accesorio 'para-ipad' no es universal para celulares", async () => {
  const { fitsPhoneModel } = await import("../src/compatibility.ts");
  const iphone14 = { id: "pm_iphone14", connector: "lightning" as const };
  assert.equal(fitsPhoneModel({ category: "accesorios", subcategory: "para-ipad" }, iphone14), false);
  assert.equal(fitsPhoneModel({ category: "accesorios" }, iphone14), true);
  assert.equal(fitsPhoneModel({ category: "accesorios", subcategory: null }, iphone14), true);
  // Si lista el modelo, manda la lista
  assert.equal(fitsPhoneModel({ category: "accesorios", subcategory: "para-ipad", compatibleModelIds: ["pm_iphone14"] }, iphone14), true);
});

test("(0.16.0) cupones: código en mayúsculas, PATCH con null para quitar límites y campos opcionales", async () => {
  const { AdminCouponCreate, AdminCouponUpdate, CartQuote, Order, adminEndpoints } = await import("../src/index.ts");
  assert.equal(AdminCouponCreate.parse({ code: " bienvenida-10 ", type: "porcentaje", value: 10 }).code, "BIENVENIDA-10");
  assert.equal(AdminCouponCreate.safeParse({ code: "con espacio", type: "monto", value: 5000 }).success, false);
  assert.equal(AdminCouponCreate.safeParse({ code: "OK1", type: "monto", value: 0 }).success, false);
  assert.deepEqual(AdminCouponUpdate.parse({ endsAt: null, maxUses: null }), { endsAt: null, maxUses: null });
  assert.equal("code" in AdminCouponUpdate.shape, false);
  // Retrocompatible: una cotización y un pedido sin los campos nuevos siguen siendo válidos.
  const quote = { lines: [], subtotalCop: 0, shippingCop: 0, discountCop: 0, totalCop: 0 };
  assert.ok(CartQuote.safeParse(quote).success);
  assert.ok(CartQuote.safeParse({ ...quote, coupon: { code: "X10", discountCop: 1000 }, couponError: "No aplica" }).success);
  assert.ok(Order.shape.couponCode.safeParse(undefined).success);
  assert.equal(adminEndpoints.updateCoupon.path, "/v1/admin/coupons/:id");
  assert.equal(adminEndpoints.createCoupon.role, "admin");
});

test("(0.17.0) subcategorías desde el panel: rutas, esquemas y lista inicial de respaldo", async () => {
  const c = await import("../src/index.ts");
  assert.equal(c.endpoints.listSubcategories.path, "/v1/subcategories");
  assert.equal(c.adminEndpoints.reorderSubcategories.path, "/v1/admin/subcategories/order");
  assert.equal(c.adminEndpoints.deleteSubcategory.method, "DELETE");
  assert.equal(c.adminEndpoints.createSubcategory.role, "admin");
  const item = { id: "sc_audio_parlantes", category: "audio", key: "parlantes", label: "Parlantes", position: 1 };
  assert.ok(c.SubcategoryListResponse.safeParse({ items: [item] }).success);
  assert.ok(c.AdminSubcategory.safeParse({ ...item, isActive: false, productCount: 3 }).success);
  assert.equal(c.AdminSubcategoryCreate.parse({ category: "audio", label: "  Micrófonos " }).label, "Micrófonos");
  assert.equal(c.AdminSubcategoryCreate.safeParse({ category: "audio", label: "x".repeat(41) }).success, false);
  assert.equal(c.AdminSubcategoryCreate.safeParse({ category: "audio", label: " " }).success, false);
  assert.equal("key" in c.AdminSubcategoryUpdate.shape, false);
  assert.deepEqual(c.AdminSubcategoryUpdate.parse({ isActive: false }), { isActive: false });
  assert.equal(c.AdminSubcategoryOrder.safeParse({ category: "audio", ids: [] }).success, false);
  // La lista fija sigue de respaldo.
  assert.equal(c.subcategoryLabel("cargadores", "power-banks"), "Power banks");
});
