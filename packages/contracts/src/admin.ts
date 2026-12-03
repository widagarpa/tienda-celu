/**
 * Contrato del panel de administración (/v1/admin/*). Agregado en 0.2.0 (API-07/08/09).
 *
 * Autenticación: `POST /v1/admin/auth/login` devuelve un token opaco que se envía como
 * `Authorization: Bearer <token>` en el resto de rutas admin. Roles:
 * - admin: todo (productos, precios, modelos de celular, inventario, pedidos).
 * - staff: ve todo, ajusta stock y cambia estados de pedidos; no crea ni edita productos.
 *
 * Los esquemas de entrada NO tienen `.default()` a propósito: en un PATCH un campo ausente
 * significa "no cambiar". En la creación, la API aplica los mismos defaults que `Product`.
 */
import { z } from "zod";
import { Category, Condition, ConditionType, Connector, OperatingSystem, PhoneModel, Product, ProductImage, Quality, SubcategoryItem, Variant } from "./catalog.ts";
import { Order, OrderStatus, PaymentMethod, PaymentProofInfo } from "./orders.ts";
import { Cop, Id, IsoDate, Pagination, Slug, paginated } from "./primitives.ts";

/** Booleano en query string: "true"/"1" → true, "false"/"0" → false. */
export const QueryBoolean = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");

// ---------------------------------------------------------------------------
// Autenticación
// ---------------------------------------------------------------------------

export const StaffRole = z.enum(["admin", "staff"]);

export const StaffUser = z.object({
  id: Id,
  email: z.email(),
  name: z.string(),
  role: StaffRole,
});

export const AdminLoginRequest = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Correo inválido")),
  password: z.string().min(1).max(200),
});

export const AdminLoginResponse = z.object({
  /** Token opaco para `Authorization: Bearer`. */
  token: z.string().min(20),
  expiresAt: IsoDate,
  user: StaffUser,
});

export const OkResponse = z.object({ ok: z.literal(true) });

// ---------------------------------------------------------------------------
// Empleados (0.4.0): solo el admin los gestiona
// ---------------------------------------------------------------------------

/** Mínimo 10 caracteres: en un panel con datos de clientes no vale "123456". */
export const StaffPassword = z.string().min(10, "La clave debe tener al menos 10 caracteres").max(200);

export const StaffAccount = StaffUser.extend({
  isActive: z.boolean(),
  /** Bloqueada por intentos fallidos hasta esta fecha. */
  lockedUntil: IsoDate.optional(),
  lastLoginAt: IsoDate.optional(),
  createdAt: IsoDate,
});

export const StaffListResponse = z.object({ items: z.array(StaffAccount) });

export const StaffCreate = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Correo inválido")),
  name: z.string().trim().min(2).max(80),
  role: StaffRole,
  /** Clave inicial: el empleado la cambia al entrar (POST /v1/admin/auth/password). */
  password: StaffPassword,
});

export const StaffUpdate = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: StaffRole.optional(),
  /** false = no puede entrar y se cierran sus sesiones. */
  isActive: z.boolean().optional(),
  /** Nueva clave (restablecer): cierra sus sesiones abiertas. */
  password: StaffPassword.optional(),
  /** true = quita el bloqueo por intentos fallidos. */
  unlock: z.literal(true).optional(),
});

export const ChangeOwnPassword = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: StaffPassword,
});

// ---------------------------------------------------------------------------
// Productos y variantes (vista admin: incluye inactivos y datos internos)
// ---------------------------------------------------------------------------

export const AdminVariant = Variant.extend({
  /** IMEI / serial internos (reacondicionados). Nunca salen en la API pública. */
  imei: z.string().optional(),
  serial: z.string().optional(),
  lowStockThreshold: z.number().int().nonnegative(),
  isLowStock: z.boolean(),
  isActive: z.boolean(),
});

export const AdminProduct = Product.extend({
  variants: z.array(AdminVariant).min(1),
  isActive: z.boolean(),
  updatedAt: IsoDate,
});

export const AdminProductListQuery = Pagination.extend({
  q: z.string().trim().max(100).optional(),
  category: Category.optional(),
  /** Por defecto se listan también los inactivos. */
  isActive: QueryBoolean.optional(),
});

export const AdminProductSummary = z.object({
  id: Id,
  slug: Slug,
  name: z.string(),
  category: Category,
  /** (0.14.0, opcional) Subcategoría (ver `Product.subcategory`). */
  subcategory: z.string().min(1).optional(),
  brand: z.string(),
  imageUrl: z.url(),
  minPriceCop: Cop,
  totalStock: z.number().int().nonnegative(),
  variantCount: z.number().int().nonnegative(),
  lowStockVariants: z.number().int().nonnegative(),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  updatedAt: IsoDate,
});

export const AdminProductListResponse = paginated(AdminProductSummary);

const ImageInput = ProductImage.extend({ alt: z.string().max(200).optional() });

/** Campos editables de una variante (sin defaults: ver nota arriba). */
export const AdminVariantFields = z.object({
  sku: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  attributes: z.record(z.string(), z.string()).optional(),
  priceCop: Cop,
  /** null = quitar el precio anterior (fin de la oferta). */
  compareAtPriceCop: Cop.nullable().optional(),
  stock: z.number().int().nonnegative().optional(),
  condition: Condition,
  imei: z.string().trim().max(32).nullable().optional(),
  serial: z.string().trim().max(64).nullable().optional(),
  lowStockThreshold: z.number().int().nonnegative().max(1000).optional(),
  images: z.array(ImageInput).max(20).optional(),
  isActive: z.boolean().optional(),
});

/**
 * (0.13.0) Al crear, el SKU es opcional: si no viene, la API lo genera único a partir del nombre del
 * producto y de la variante (ej. "FOR-SIL-CON-NEG"). Lo devuelve en la respuesta.
 */
export const AdminVariantCreate = AdminVariantFields.extend({
  sku: AdminVariantFields.shape.sku.optional(),
});
export const AdminVariantUpdate = AdminVariantFields.partial();

/** Campos editables de un producto (sin variantes ni defaults). */
export const AdminProductFields = z.object({
  /** Si no llega, se genera a partir del nombre. */
  slug: Slug.optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().max(4000).optional(),
  category: Category,
  /**
   * (0.14.0) Clave de subcategoría ("power-banks"). null = sin subcategoría. (0.17.0) Tiene que ser una
   * subcategoría ACTIVA de su categoría (tabla del panel, `listSubcategories`); si no → 400. Reenviar la
   * que el producto ya tiene se acepta aunque esté desactivada. Si un PATCH cambia la categoría sin mandar subcategoría y la anterior no es de la
   * nueva categoría, la API la quita.
   */
  subcategory: Slug.max(40).nullable().optional(),
  brand: z.string().trim().min(1).max(60),
  /** null = sin calidad (celulares). */
  quality: Quality.nullable().optional(),
  phoneModelId: Id.nullable().optional(),
  compatibleModelIds: z.array(Id).max(200).optional(),
  /** (0.10.0) Conector que entra al celular (cables, cargadores con cable). null = no depende de uno. */
  connector: Connector.nullable().optional(),
  warrantyMonths: z.number().int().min(0).max(36).optional(),
  images: z.array(ImageInput).min(1).max(20),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const AdminProductCreate = AdminProductFields.extend({
  variants: z.array(AdminVariantCreate).min(1).max(50),
});

export const AdminProductUpdate = AdminProductFields.partial();

/** Ajuste de stock: suma/resta unidades (ingreso de mercancía, conteo, daño). */
export const StockAdjustment = z.object({
  delta: z
    .number()
    .int()
    .refine((n) => n !== 0, "El ajuste no puede ser 0"),
  reason: z.enum(["ingreso", "ajuste"]),
  note: z.string().trim().max(200).optional(),
});

// ---------------------------------------------------------------------------
// Inventario
// ---------------------------------------------------------------------------

export const InventoryQuery = Pagination.extend({
  q: z.string().trim().max(100).optional(),
  category: Category.optional(),
  lowStockOnly: QueryBoolean.optional(),
});

export const InventoryItem = z.object({
  variantId: Id,
  productId: Id,
  productName: z.string(),
  productSlug: Slug,
  category: Category,
  sku: z.string(),
  label: z.string(),
  priceCop: Cop,
  stock: z.number().int().nonnegative(),
  lowStockThreshold: z.number().int().nonnegative(),
  isLowStock: z.boolean(),
  condition: ConditionType,
  imei: z.string().optional(),
  serial: z.string().optional(),
  isActive: z.boolean(),
});

export const InventoryResponse = paginated(InventoryItem).extend({
  /** Variantes activas con stock en o bajo su umbral (para la alerta del panel). */
  lowStockCount: z.number().int().nonnegative(),
});

export const InventoryMovement = z.object({
  id: Id,
  delta: z.number().int(),
  stockAfter: z.number().int(),
  reason: z.enum(["venta", "cancelacion", "ajuste", "ingreso"]),
  note: z.string().optional(),
  orderCode: z.string().optional(),
  at: IsoDate,
});

export const StockAdjustmentResponse = z.object({
  variant: AdminVariant,
  movement: InventoryMovement,
});

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

export const AdminOrderListQuery = Pagination.extend({
  status: OrderStatus.optional(),
  /** Código, nombre o WhatsApp del cliente. */
  q: z.string().trim().max(100).optional(),
  /**
   * (0.13.0) Solo lo que hay que despachar: pagados + contraentrega pendientes (se pagan al
   * recibir, así que se despachan sin pago). Se combina con `q`; no con `status`.
   */
  toShip: QueryBoolean.optional(),
});

export const AdminOrderSummary = z.object({
  id: Id,
  code: z.string(),
  status: OrderStatus,
  paymentMethod: PaymentMethod,
  customerName: z.string(),
  customerWhatsapp: z.string(),
  city: z.string(),
  itemCount: z.number().int().nonnegative(),
  totalCop: Cop,
  createdAt: IsoDate,
  updatedAt: IsoDate,
});

export const AdminOrderListResponse = paginated(AdminOrderSummary);

export const UpdateOrderStatusRequest = z.object({
  status: OrderStatus,
  /** Nota visible en el rastreo, ej. "Guía Servientrega 123456". */
  note: z.string().trim().max(200).optional(),
});

/** Detalle admin = pedido completo + qué estados siguen. */
export const AdminOrder = Order.extend({
  allowedNextStatuses: z.array(OrderStatus),
  /** (0.6.0, opcional) Último comprobante de pago que subió el cliente. */
  paymentProof: PaymentProofInfo.optional(),
});

// ---------------------------------------------------------------------------
// Modelos de celular
// ---------------------------------------------------------------------------

export const AdminPhoneModelCreate = z.object({
  slug: Slug.optional(),
  brand: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(60),
  aliases: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  releaseYear: z.number().int().min(2010).max(2100).nullable().optional(),
  /** (0.3.0) Si no llega se deduce de la marca (Apple → ios). */
  os: OperatingSystem.nullable().optional(),
  /** (0.10.0) Conector del celular. No se deduce: un Android económico puede ser micro USB. */
  connector: Connector.nullable().optional(),
});
export const AdminPhoneModelUpdate = AdminPhoneModelCreate.partial();

// ---------------------------------------------------------------------------
// (0.10.0) Búsquedas sin resultados: lo que la gente pide y la tienda no tiene
// ---------------------------------------------------------------------------

/**
 * Una búsqueda de la tienda que no encontró nada, agrupada. Solo se registran búsquedas "puras"
 * (texto, y si acaso categoría o "solo para mi celular"): si había precio, marca, condición, calidad,
 * sistema o "solo disponibles", el cero puede ser por el filtro y no por falta de producto.
 * Sin datos personales.
 */
export const SearchMiss = z.object({
  /**
   * Palabras normalizadas (sin tildes, con sinónimos), sin el modelo si lo escribió: "funda iPhone 14",
   * "forro iphone 14" y "forro" con el selector en iPhone 14 son la misma fila ("forro" · iPhone 14).
   */
  query: z.string(),
  /** La última forma en que alguien lo escribió. */
  example: z.string(),
  category: Category.optional(),
  /** Para qué celular lo buscaba: el del selector "Mi celu" o el que escribió en la búsqueda. */
  phoneModelId: Id.optional(),
  phoneModelName: z.string().optional(),
  /** Veces que se buscó desde `firstSearchedAt` (aprox.: la web guarda resultados unos minutos). */
  count: z.number().int().positive(),
  firstSearchedAt: IsoDate,
  lastSearchedAt: IsoDate,
});

export const SearchMissListQuery = z.object({
  /** Solo las buscadas en los últimos N días. */
  days: z.coerce.number().int().min(1).max(365).default(30),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** Más buscadas primero. */
export const SearchMissListResponse = z.object({ items: z.array(SearchMiss) });

// ---------------------------------------------------------------------------
// (0.11.0) Fotos de producto (API-08): el panel sube la foto y guarda el link que devuelve
// ---------------------------------------------------------------------------

/** Peso máximo de una foto de producto (el límite de la cuenta gratuita de Cloudinary). */
export const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** Tipos aceptados (la API los reconoce por sus primeros bytes, no por el nombre). */
export const ProductImageMime = z.enum(["image/jpeg", "image/png", "image/webp"]);

/** Foto ya subida a Cloudinary: su `url` va en `images` del producto o de la variante. */
export const UploadedImage = z.object({
  url: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().nonnegative(),
});

/** `?check=true` además prueba las llaves contra Cloudinary (sin subir nada). */
export const UploadStatusQuery = z.object({ check: QueryBoolean.optional() });

/**
 * ¿Se pueden subir fotos? false = falta CLOUDINARY_URL o está mal escrita (se siguen aceptando links).
 * - `verified`: solo con `?check=true`; true si Cloudinary aceptó las llaves.
 * - `reason`: qué corregir (CLOUDINARY_URL mal escrita, llaves rechazadas…), sin mostrar el secreto.
 */
export const UploadStatus = z.object({
  productImages: z.boolean(),
  verified: z.boolean().optional(),
  reason: z.string().optional(),
});

// ---------------------------------------------------------------------------
// (0.16.0) Cupones (API-12): solo el admin los gestiona; el checkout los aplica
// ---------------------------------------------------------------------------

/** porcentaje: `value` de 1 a 100 sobre el subtotal de productos. monto: `value` en COP. */
export const CouponType = z.enum(["porcentaje", "monto"]);

/** Estado calculado para el panel. */
export const CouponStatus = z.enum(["vigente", "programado", "vencido", "agotado", "inactivo"]);

/** Código: letras, números, guion o guion bajo; se guarda en mayúsculas ("bienvenida" → "BIENVENIDA"). */
export const CouponCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{3,20}$/, "El código lleva de 3 a 20 letras, números, guion o guion bajo, sin espacios");

export const AdminCoupon = z.object({
  id: Id,
  code: z.string(),
  type: CouponType,
  value: z.number().int().positive(),
  /** Nota interna, ej. "Campaña Instagram diciembre". */
  description: z.string().optional(),
  /** Vigencia: desde / hasta (sin fecha = sin límite). */
  startsAt: IsoDate.optional(),
  endsAt: IsoDate.optional(),
  isActive: z.boolean(),
  /** Compra mínima (subtotal de productos, sin envío). */
  minSubtotalCop: Cop.optional(),
  /** Usos en total y por WhatsApp (sin valor = sin límite). */
  maxUses: z.number().int().positive().optional(),
  maxUsesPerWhatsapp: z.number().int().positive().optional(),
  /** Pedidos que lo usaron (un pedido cancelado devuelve su uso). */
  usedCount: z.number().int().nonnegative(),
  status: CouponStatus,
  createdAt: IsoDate,
  updatedAt: IsoDate,
});

export const AdminCouponListResponse = z.object({ items: z.array(AdminCoupon) });

/**
 * Crear cupón. La API además valida: porcentaje ≤ 100 y `endsAt` posterior a `startsAt`
 * (400 con `details.field`). Código repetido → 409.
 */
export const AdminCouponCreate = z.object({
  code: CouponCode,
  type: CouponType,
  value: z.number().int().positive(),
  description: z.string().trim().max(120).optional(),
  startsAt: IsoDate.optional(),
  endsAt: IsoDate.optional(),
  /** Por defecto true. */
  isActive: z.boolean().optional(),
  minSubtotalCop: Cop.optional(),
  maxUses: z.number().int().positive().optional(),
  maxUsesPerWhatsapp: z.number().int().positive().optional(),
});

/** Editar: campo ausente = no cambiar; `null` = quitar el límite o la fecha. El código no se cambia. */
export const AdminCouponUpdate = z.object({
  type: CouponType.optional(),
  value: z.number().int().positive().optional(),
  description: z.string().trim().max(120).nullable().optional(),
  startsAt: IsoDate.nullable().optional(),
  endsAt: IsoDate.nullable().optional(),
  /** false = desactivar (deja de aplicar en el checkout de inmediato). */
  isActive: z.boolean().optional(),
  minSubtotalCop: Cop.nullable().optional(),
  maxUses: z.number().int().positive().nullable().optional(),
  maxUsesPerWhatsapp: z.number().int().positive().nullable().optional(),
});

// ---------------------------------------------------------------------------
// (0.17.0) Subcategorías: el admin las crea, renombra, ordena, desactiva y borra
// ---------------------------------------------------------------------------

const SubcategoryLabel = z.string().trim().min(1).max(40);

/** Lo de `SubcategoryItem` más su estado y cuántos productos (activos o no) la usan. */
export const AdminSubcategory = SubcategoryItem.extend({
  isActive: z.boolean(),
  productCount: z.number().int().nonnegative(),
});

/** Todas, también las inactivas, por categoría y posición. */
export const AdminSubcategoryListResponse = z.object({ items: z.array(AdminSubcategory) });

/**
 * Crear: la `key` sale del nombre ("Power banks" → "power-banks") y queda al final de su categoría.
 * 409 si ese nombre ya existe en la categoría (sin importar mayúsculas ni tildes).
 */
export const AdminSubcategoryCreate = z.object({ category: Category, label: SubcategoryLabel });

/**
 * Editar: campo ausente = no cambiar. Renombrar no cambia la `key` (los productos y los enlaces siguen
 * sirviendo). `isActive: false` la saca de filtros y del selector; sus productos la conservan.
 */
export const AdminSubcategoryUpdate = z.object({
  label: SubcategoryLabel.optional(),
  position: z.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
});

/** Reordenar una categoría: `ids` son TODAS sus subcategorías (también inactivas) en el orden nuevo. */
export const AdminSubcategoryOrder = z.object({ category: Category, ids: z.array(Id).min(1).max(200) });

// ---------------------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------------------

/** Rutas del panel. Todas (salvo login) exigen `Authorization: Bearer <token>`. */
export const adminEndpoints = {
  login: { method: "POST", path: "/v1/admin/auth/login", body: AdminLoginRequest, response: AdminLoginResponse },
  logout: { method: "POST", path: "/v1/admin/auth/logout", response: OkResponse },
  me: { method: "GET", path: "/v1/admin/auth/me", response: StaffUser },

  listProducts: { method: "GET", path: "/v1/admin/products", query: AdminProductListQuery, response: AdminProductListResponse },
  getProduct: { method: "GET", path: "/v1/admin/products/:id", response: AdminProduct },
  createProduct: { method: "POST", path: "/v1/admin/products", body: AdminProductCreate, response: AdminProduct, role: "admin" },
  updateProduct: { method: "PATCH", path: "/v1/admin/products/:id", body: AdminProductUpdate, response: AdminProduct, role: "admin" },
  /** Borrado lógico (isActive=false). */
  deleteProduct: { method: "DELETE", path: "/v1/admin/products/:id", response: OkResponse, role: "admin" },

  createVariant: { method: "POST", path: "/v1/admin/products/:id/variants", body: AdminVariantCreate, response: AdminProduct, role: "admin" },
  updateVariant: { method: "PATCH", path: "/v1/admin/variants/:id", body: AdminVariantUpdate, response: AdminProduct, role: "admin" },
  /** Borrado lógico de la variante. */
  deleteVariant: { method: "DELETE", path: "/v1/admin/variants/:id", response: AdminProduct, role: "admin" },
  adjustStock: { method: "POST", path: "/v1/admin/variants/:id/stock", body: StockAdjustment, response: StockAdjustmentResponse },
  listMovements: { method: "GET", path: "/v1/admin/variants/:id/movements", response: z.object({ items: z.array(InventoryMovement) }) },

  inventory: { method: "GET", path: "/v1/admin/inventory", query: InventoryQuery, response: InventoryResponse },

  listOrders: { method: "GET", path: "/v1/admin/orders", query: AdminOrderListQuery, response: AdminOrderListResponse },
  getOrder: { method: "GET", path: "/v1/admin/orders/:code", response: AdminOrder },
  updateOrderStatus: { method: "PATCH", path: "/v1/admin/orders/:code/status", body: UpdateOrderStatusRequest, response: AdminOrder },
  /** (0.6.0) Descarga el comprobante: responde el archivo (Content-Type del archivo), 404 si no hay. */
  getPaymentProof: { method: "GET", path: "/v1/admin/orders/:code/payment-proof", response: "binary" },

  createPhoneModel: { method: "POST", path: "/v1/admin/phone-models", body: AdminPhoneModelCreate, response: PhoneModel, role: "admin" },
  updatePhoneModel: { method: "PATCH", path: "/v1/admin/phone-models/:id", body: AdminPhoneModelUpdate, response: PhoneModel, role: "admin" },

  /** (0.10.0) "Lo que buscan y no tenemos": búsquedas sin resultados, más buscadas primero. */
  listSearchMisses: { method: "GET", path: "/v1/admin/search-misses", query: SearchMissListQuery, response: SearchMissListResponse },

  /**
   * (0.11.0) ¿Está configurada la subida de fotos? Para mostrar u ocultar el botón en el panel.
   * `?check=true` prueba las llaves con Cloudinary ("Probar conexión").
   */
  uploadStatus: { method: "GET", path: "/v1/admin/uploads/status", query: UploadStatusQuery, response: UploadStatus },
  /**
   * (0.11.0) Sube una foto de producto (multipart/form-data, campo `file`: JPG, PNG o WEBP de máximo
   * 10 MB) y responde 201 con su `url`. 409 si falta configurar Cloudinary; 400 si el archivo no sirve.
   */
  uploadProductImage: {
    method: "POST",
    path: "/v1/admin/uploads/product-image",
    contentType: "multipart/form-data",
    response: UploadedImage,
    role: "admin",
  },

  /** (0.4.0) Empleados. Siempre queda al menos un admin activo. */
  listStaff: { method: "GET", path: "/v1/admin/users", response: StaffListResponse, role: "admin" },
  createStaff: { method: "POST", path: "/v1/admin/users", body: StaffCreate, response: StaffAccount, role: "admin" },
  updateStaff: { method: "PATCH", path: "/v1/admin/users/:id", body: StaffUpdate, response: StaffAccount, role: "admin" },
  /** (0.4.0) Cualquier usuario cambia su propia clave; cierra sus otras sesiones. */
  changePassword: { method: "POST", path: "/v1/admin/auth/password", body: ChangeOwnPassword, response: OkResponse },

  /** (0.16.0) Cupones, más nuevos primero. Desactivar = PATCH `{ isActive: false }`. */
  listCoupons: { method: "GET", path: "/v1/admin/coupons", response: AdminCouponListResponse, role: "admin" },
  createCoupon: { method: "POST", path: "/v1/admin/coupons", body: AdminCouponCreate, response: AdminCoupon, role: "admin" },
  updateCoupon: { method: "PATCH", path: "/v1/admin/coupons/:id", body: AdminCouponUpdate, response: AdminCoupon, role: "admin" },

  /** (0.17.0) Subcategorías (también inactivas) con `productCount`. */
  listSubcategories: { method: "GET", path: "/v1/admin/subcategories", response: AdminSubcategoryListResponse, role: "admin" },
  /** 201; 409 si el nombre ya existe en la categoría. */
  createSubcategory: { method: "POST", path: "/v1/admin/subcategories", body: AdminSubcategoryCreate, response: AdminSubcategory, role: "admin" },
  /** Renombrar, mover o desactivar. 409 si el nombre nuevo ya existe en la categoría. */
  updateSubcategory: { method: "PATCH", path: "/v1/admin/subcategories/:id", body: AdminSubcategoryUpdate, response: AdminSubcategory, role: "admin" },
  /** 409 si algún producto la usa: el panel ofrece desactivarla. */
  deleteSubcategory: { method: "DELETE", path: "/v1/admin/subcategories/:id", response: OkResponse, role: "admin" },
  /** Reordena una categoría; responde la lista completa como `listSubcategories`. 400 si `ids` no son todas las de la categoría. */
  reorderSubcategories: { method: "PUT", path: "/v1/admin/subcategories/order", body: AdminSubcategoryOrder, response: AdminSubcategoryListResponse, role: "admin" },
} as const;

export type AdminEndpointName = keyof typeof adminEndpoints;

// Tipos
export type StaffRole = z.output<typeof StaffRole>;
export type StaffUser = z.output<typeof StaffUser>;
export type AdminLoginRequest = z.input<typeof AdminLoginRequest>;
export type AdminLoginResponse = z.output<typeof AdminLoginResponse>;
export type AdminVariant = z.output<typeof AdminVariant>;
export type AdminProduct = z.output<typeof AdminProduct>;
export type AdminProductListQuery = z.input<typeof AdminProductListQuery>;
export type AdminProductSummary = z.output<typeof AdminProductSummary>;
export type AdminProductListResponse = z.output<typeof AdminProductListResponse>;
export type SearchMiss = z.output<typeof SearchMiss>;
export type SearchMissListQuery = z.input<typeof SearchMissListQuery>;
export type SearchMissListResponse = z.output<typeof SearchMissListResponse>;
export type ProductImageMime = z.output<typeof ProductImageMime>;
export type UploadedImage = z.output<typeof UploadedImage>;
export type UploadStatus = z.output<typeof UploadStatus>;
export type UploadStatusQuery = z.input<typeof UploadStatusQuery>;
export type AdminVariantCreate = z.input<typeof AdminVariantCreate>;
export type AdminVariantUpdate = z.input<typeof AdminVariantUpdate>;
export type AdminProductCreate = z.input<typeof AdminProductCreate>;
export type AdminProductUpdate = z.input<typeof AdminProductUpdate>;
export type StockAdjustment = z.input<typeof StockAdjustment>;
export type InventoryQuery = z.input<typeof InventoryQuery>;
export type InventoryItem = z.output<typeof InventoryItem>;
export type InventoryResponse = z.output<typeof InventoryResponse>;
export type InventoryMovement = z.output<typeof InventoryMovement>;
export type AdminOrderListQuery = z.input<typeof AdminOrderListQuery>;
export type AdminOrderSummary = z.output<typeof AdminOrderSummary>;
export type AdminOrderListResponse = z.output<typeof AdminOrderListResponse>;
export type UpdateOrderStatusRequest = z.input<typeof UpdateOrderStatusRequest>;
export type AdminOrder = z.output<typeof AdminOrder>;
export type AdminPhoneModelCreate = z.input<typeof AdminPhoneModelCreate>;
export type AdminPhoneModelUpdate = z.input<typeof AdminPhoneModelUpdate>;
export type StaffAccount = z.output<typeof StaffAccount>;
export type StaffCreate = z.input<typeof StaffCreate>;
export type StaffUpdate = z.input<typeof StaffUpdate>;
export type ChangeOwnPassword = z.input<typeof ChangeOwnPassword>;
export type CouponType = z.output<typeof CouponType>;
export type CouponStatus = z.output<typeof CouponStatus>;
export type AdminCoupon = z.output<typeof AdminCoupon>;
export type AdminCouponListResponse = z.output<typeof AdminCouponListResponse>;
export type AdminCouponCreate = z.input<typeof AdminCouponCreate>;
export type AdminCouponUpdate = z.input<typeof AdminCouponUpdate>;
export type AdminSubcategory = z.output<typeof AdminSubcategory>;
export type AdminSubcategoryListResponse = z.output<typeof AdminSubcategoryListResponse>;
export type AdminSubcategoryCreate = z.input<typeof AdminSubcategoryCreate>;
export type AdminSubcategoryUpdate = z.input<typeof AdminSubcategoryUpdate>;
export type AdminSubcategoryOrder = z.input<typeof AdminSubcategoryOrder>;
