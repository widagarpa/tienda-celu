import { z } from "zod";
import { Cop, Id, IsoDate, Pagination, Slug, paginated } from "./primitives.ts";

// ---------------------------------------------------------------------------
// Enumeraciones del catálogo
// Las etiquetas visibles (ej. "Forros") las pone el front; aquí van claves estables.
// ---------------------------------------------------------------------------

/**
 * Categorías nombradas como busca la gente en Colombia (ver docs/PALABRAS-CLAVE.md).
 * (0.14.0) tablets, computadores, relojes, movilidad y otros, para el catálogo real. Sus subcategorías
 * están en `SUBCATEGORIES` (src/subcategories.ts).
 */
export const Category = z.enum([
  "celulares",
  "forros",
  "vidrios",
  "cargadores",
  "audio",
  "gaming",
  "accesorios",
  "tablets",
  "computadores",
  "relojes",
  "movilidad",
  "otros",
]);

/** Calidad del accesorio. No aplica a celulares. */
export const Quality = z.enum(["original", "aaa", "generico"]);

/** Grado estético de un celular reacondicionado. */
export const Grade = z.enum(["A", "B", "C"]);

/**
 * Condición de una variante vendible.
 * - nuevo: sellado / sin uso.
 * - reacondicionado: usado revisado; lleva grado y salud de batería (0-100 %).
 */
export const Condition = z.discriminatedUnion("type", [
  z.object({ type: z.literal("nuevo") }),
  z.object({
    type: z.literal("reacondicionado"),
    grade: Grade,
    batteryHealth: z.number().int().min(0).max(100),
  }),
]);

export const ConditionType = z.enum(["nuevo", "reacondicionado"]);

/** (0.3.0) Sistema operativo del modelo: "ios" (iPhone) o "android". */
export const OperatingSystem = z.enum(["ios", "android"]);

/**
 * (0.10.0) Conector de carga del celular, o el que entra al celular en un cable, cargador con cable
 * o audífonos de cable. iPhone 5 a 14: lightning; iPhone 15 en adelante y casi todo Android: usb_c.
 */
export const Connector = z.enum(["lightning", "usb_c", "micro_usb"]);

// ---------------------------------------------------------------------------
// Modelos de celular (para el selector "¿Cuál es tu celular?")
// ---------------------------------------------------------------------------

export const PhoneModel = z.object({
  id: Id,
  slug: Slug,
  brand: z.string().min(1), // "Apple", "Samsung", "Xiaomi", "Motorola"...
  name: z.string().min(1), // "iPhone 13", "Galaxy A55"
  /** Formas en que la gente lo escribe: "ip 13", "iphone13", "a55". Ayudan a la búsqueda. */
  aliases: z.array(z.string()).default([]),
  releaseYear: z.number().int().min(2010).max(2100).optional(),
  /** (0.3.0, opcional) Para el filtro "Android / iPhone". */
  os: OperatingSystem.optional(),
  /**
   * (0.10.0, opcional) Conector del celular. Sin dato, a este modelo solo le aparecen los accesorios
   * universales que no dependen de un conector (ver `fitsPhoneModel`).
   */
  connector: Connector.optional(),
});

// ---------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------

export const ProductImage = z.object({
  url: z.url(),
  alt: z.string().default(""),
});

/** Unidad vendible (SKU). Un iPhone 13 128 GB grado A con 89 % de batería es una variante. */
export const Variant = z.object({
  id: Id,
  sku: z.string().min(1).max(64),
  /** Texto corto visible: "128 GB · Negro · Grado A". */
  label: z.string().min(1),
  /** Atributos libres: color, capacidad, tipo de vidrio ("9D", "privacidad"), potencia ("25W"). */
  attributes: z.record(z.string(), z.string()).default({}),
  priceCop: Cop,
  /** Precio antes del descuento, si hay oferta. */
  compareAtPriceCop: Cop.optional(),
  stock: z.number().int().nonnegative(),
  condition: Condition,
  /** Fotos propias de esta unidad (clave en reacondicionados). Si está vacío se usan las del producto. */
  images: z.array(ProductImage).default([]),
});

/**
 * (0.9.0) Variante en versión liviana para listados: lo que usan la tarjeta (botón "+" = la más
 * barata con stock, texto "Grado A · 89 % batería") y la retoma (celulares con stock), sin pedir
 * el detalle de cada producto. Mismos campos y significado que en `Variant`.
 */
export const VariantSummary = Variant.pick({
  id: true,
  label: true,
  priceCop: true,
  compareAtPriceCop: true,
  stock: true,
  condition: true,
});

export const Product = z.object({
  id: Id,
  slug: Slug,
  name: z.string().min(1),
  description: z.string().default(""),
  category: Category,
  /**
   * (0.14.0, opcional) Subcategoría: su clave ("power-banks"). Es texto y no enum, para que una
   * subcategoría nueva no rompa a quien valida. (0.17.0) El nombre sale de `GET /v1/subcategories`
   * (`subcategoryLabel` del contrato queda de respaldo).
   */
  subcategory: z.string().min(1).optional(),
  brand: z.string().min(1),
  /** Solo accesorios. */
  quality: Quality.optional(),
  /** Si el producto ES un celular, a qué modelo corresponde. */
  phoneModelId: Id.optional(),
  /** Si el producto es un accesorio, con qué modelos es compatible. Vacío = universal. */
  compatibleModelIds: z.array(Id).default([]),
  /**
   * (0.10.0, opcional) Solo accesorios que entran al celular (cables, cargadores con cable, audífonos
   * de cable): su conector. Un universal con conector solo le sirve a los modelos con ese conector.
   */
  connector: Connector.optional(),
  warrantyMonths: z.number().int().min(0).max(36).default(0),
  images: z.array(ProductImage).min(1),
  variants: z.array(Variant).min(1),
  tags: z.array(z.string()).default([]),
  isFeatured: z.boolean().default(false),
  createdAt: IsoDate,
});

/** Versión liviana para listados y tarjetas. */
export const ProductSummary = z.object({
  id: Id,
  slug: Slug,
  name: z.string(),
  category: Category,
  /** (0.14.0, opcional) Subcategoría (ver `Product.subcategory`). */
  subcategory: z.string().min(1).optional(),
  brand: z.string(),
  quality: Quality.optional(),
  imageUrl: z.url(),
  minPriceCop: Cop,
  compareAtPriceCop: Cop.optional(),
  inStock: z.boolean(),
  conditions: z.array(ConditionType).min(1),
  isFeatured: z.boolean(),
  /** (0.2.0, opcional) Si el producto ES un celular, su modelo. */
  phoneModelId: Id.optional(),
  /** (0.2.0, opcional) Modelos compatibles del accesorio. Vacío = universal (según categoría). */
  compatibleModelIds: z.array(Id).optional(),
  /** (0.10.0, opcional) Conector del accesorio (ver `Product.connector`). */
  connector: Connector.optional(),
  /**
   * (0.9.0, opcional) Variantes activas en versión liviana, en el mismo orden que en el detalle.
   * Con esto y `compatibleModelIds` las tarjetas se arman desde `GET /v1/products` en una sola
   * llamada. Ausente = la API no lo envía (versión anterior): pedir el detalle.
   */
  variants: z.array(VariantSummary).min(1).optional(),
});

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export const ProductSort = z.enum(["relevancia", "precio_asc", "precio_desc", "recientes"]);

/** Query string de GET /v1/products. Los números llegan como texto y se convierten. */
export const ProductListQuery = Pagination.extend({
  q: z.string().trim().max(100).optional(),
  category: Category.optional(),
  /** (0.14.0) Clave de subcategoría ("power-banks"); se combina con `category`. */
  subcategory: Slug.optional(),
  brand: z.string().optional(),
  condition: ConditionType.optional(),
  quality: Quality.optional(),
  /** Filtra a productos compatibles con este modelo (y celulares de ese modelo). */
  phoneModelId: Id.optional(),
  minPriceCop: z.coerce.number().int().nonnegative().optional(),
  maxPriceCop: z.coerce.number().int().nonnegative().optional(),
  inStockOnly: z.coerce.boolean().optional(),
  /**
   * (0.3.0) "ios" o "android": celulares de ese sistema y accesorios compatibles con al menos
   * un modelo de ese sistema (más los universales).
   */
  os: OperatingSystem.optional(),
  sort: ProductSort.default("relevancia"),
});

export const ProductListResponse = paginated(ProductSummary).extend({
  /**
   * (0.10.0, opcional) Solo cuando una búsqueda con `q` no encuentra nada: hasta 8 productos
   * disponibles que tienen todas las palabras menos una, con los mismos filtros. Para el bloque
   * "Quizás te sirva" ("forro iphone 14" → el iPhone 14 y forros de otros iPhone).
   */
  suggestions: z.array(ProductSummary).max(8).optional(),
});

export const PhoneModelListResponse = z.object({ items: z.array(PhoneModel) });

/**
 * (0.17.0) Subcategoría administrada desde el panel. `key` es lo que guarda `Product.subcategory` y lo que
 * va en `?subcategory=`: se genera del nombre al crearla y no cambia al renombrarla. `label` es el nombre
 * visible; `position`, el orden dentro de la categoría.
 */
export const SubcategoryItem = z.object({
  id: Id,
  category: Category,
  key: Slug,
  label: z.string().min(1).max(40),
  position: z.number().int(),
});

/** (0.17.0) `GET /v1/subcategories`: solo las activas, ordenadas por categoría y posición. */
export const SubcategoryListResponse = z.object({ items: z.array(SubcategoryItem) });

// Tipos (mismo nombre que el esquema)
export type Category = z.output<typeof Category>;
export type Quality = z.output<typeof Quality>;
export type Grade = z.output<typeof Grade>;
export type Condition = z.output<typeof Condition>;
export type ConditionType = z.output<typeof ConditionType>;
export type OperatingSystem = z.output<typeof OperatingSystem>;
export type Connector = z.output<typeof Connector>;
export type PhoneModel = z.output<typeof PhoneModel>;
export type ProductImage = z.output<typeof ProductImage>;
export type Variant = z.output<typeof Variant>;
export type VariantSummary = z.output<typeof VariantSummary>;
export type Product = z.output<typeof Product>;
export type ProductSummary = z.output<typeof ProductSummary>;
export type ProductSort = z.output<typeof ProductSort>;
export type ProductListQuery = z.input<typeof ProductListQuery>;
export type ProductListResponse = z.output<typeof ProductListResponse>;
export type PhoneModelListResponse = z.output<typeof PhoneModelListResponse>;
export type SubcategoryItem = z.output<typeof SubcategoryItem>;
export type SubcategoryListResponse = z.output<typeof SubcategoryListResponse>;
