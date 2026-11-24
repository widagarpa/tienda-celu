/**
 * Catálogo inicial (API-10). Parte de `@tienda-celu/contracts/fixtures` (mismos ids, para que los
 * carritos guardados con los mocks del front sigan sirviendo) y lo amplía con productos realistas.
 * Precios ilustrativos en COP (nov. 2026): el negocio los reemplaza desde el panel (BIZ-02).
 * Los IMEI/seriales son de EJEMPLO (no corresponden a equipos reales).
 */
import type { PhoneModel, Product } from "@tienda-celu/contracts";
import { phoneModels as fixtureModels, products as fixtureProducts } from "@tienda-celu/contracts/fixtures";
import type { z } from "zod";
import { productDescriptions } from "./descriptions.ts";

type ProductIn = z.input<typeof Product>;
type VariantIn = ProductIn["variants"][number];
export type SeedVariant = VariantIn & { imei?: string; serial?: string; lowStockThreshold?: number };
export type SeedProduct = Omit<ProductIn, "variants" | "createdAt"> & { variants: SeedVariant[]; createdAt?: string };

const img = (text: string) => ({
  url: `https://placehold.co/800x800/png?text=${encodeURIComponent(text)}`,
  alt: text,
});

// ---------------------------------------------------------------------------
// Modelos de celular (los 4 de los fixtures + populares en Colombia)
// ---------------------------------------------------------------------------

export const seedPhoneModels: z.input<typeof PhoneModel>[] = [
  ...fixtureModels,
  { id: "pm_iphone11", slug: "iphone-11", brand: "Apple", name: "iPhone 11", aliases: ["ip 11", "iphone11"], releaseYear: 2019, connector: "lightning" },
  { id: "pm_iphone12", slug: "iphone-12", brand: "Apple", name: "iPhone 12", aliases: ["ip 12", "iphone12"], releaseYear: 2020, connector: "lightning" },
  { id: "pm_iphone14", slug: "iphone-14", brand: "Apple", name: "iPhone 14", aliases: ["ip 14", "iphone14"], releaseYear: 2022, connector: "lightning" },
  { id: "pm_iphone16", slug: "iphone-16", brand: "Apple", name: "iPhone 16", aliases: ["ip 16", "iphone16"], releaseYear: 2024, connector: "usb_c" },
  { id: "pm_galaxya15", slug: "galaxy-a15", brand: "Samsung", name: "Galaxy A15", aliases: ["a15", "samsung a15"], releaseYear: 2023, connector: "usb_c" },
  { id: "pm_galaxya25", slug: "galaxy-a25", brand: "Samsung", name: "Galaxy A25", aliases: ["a25", "samsung a25"], releaseYear: 2023, connector: "usb_c" },
  { id: "pm_galaxys24", slug: "galaxy-s24", brand: "Samsung", name: "Galaxy S24", aliases: ["s24", "samsung s24"], releaseYear: 2024, connector: "usb_c" },
  { id: "pm_galaxya05s", slug: "galaxy-a05s", brand: "Samsung", name: "Galaxy A05s", aliases: ["a05s", "a05", "samsung a05s"], releaseYear: 2023, connector: "usb_c" },
  { id: "pm_redmi13c", slug: "redmi-13c", brand: "Xiaomi", name: "Redmi 13C", aliases: ["13c", "redmi13c"], releaseYear: 2023, connector: "usb_c" },
  { id: "pm_redminote14", slug: "redmi-note-14", brand: "Xiaomi", name: "Redmi Note 14", aliases: ["note 14", "redmi 14"], releaseYear: 2025, connector: "usb_c" },
  { id: "pm_motog54", slug: "moto-g54", brand: "Motorola", name: "Moto G54", aliases: ["g54", "motorola g54"], releaseYear: 2023, connector: "usb_c" },
  { id: "pm_motog24", slug: "moto-g24", brand: "Motorola", name: "Moto G24", aliases: ["g24", "motorola g24"], releaseYear: 2024, connector: "usb_c" },
];

// ---------------------------------------------------------------------------
// Helpers para escribir el catálogo corto
// ---------------------------------------------------------------------------

const nuevo = { type: "nuevo" } as const;
const reac = (grade: "A" | "B" | "C", batteryHealth: number) => ({ type: "reacondicionado" as const, grade, batteryHealth });

/** Variante simple de accesorio: un color/tipo con precio y stock. */
const v = (id: string, sku: string, label: string, priceCop: number, stock: number, extra: Partial<SeedVariant> = {}): SeedVariant => ({
  id,
  sku,
  label,
  priceCop,
  stock,
  condition: nuevo,
  ...extra,
});

/** Fecha de alta escalonada para que "recientes" tenga sentido. */
const day = (n: number) => new Date(Date.UTC(2026, 10, 1 + n, 17)).toISOString();

// Los fixtures guardan la estructura del contrato; aquí se les agregan datos internos.
const fixtureExtras: Record<string, Partial<SeedVariant>> = {
  var_ip13_128_negro_a: { imei: "356789100000011", lowStockThreshold: 0 },
  var_ip13_128_azul_b: { imei: "356789100000029", lowStockThreshold: 0 },
};

const fromFixtures: SeedProduct[] = fixtureProducts.map((p) => ({
  ...p,
  variants: p.variants.map((variant) => ({ ...variant, ...fixtureExtras[variant.id] })),
}));

// ---------------------------------------------------------------------------
// Catálogo ampliado
// ---------------------------------------------------------------------------

const extra: SeedProduct[] = [
  // --- Celulares ------------------------------------------------------------
  {
    id: "prd_iphone11_reac",
    slug: "iphone-11-reacondicionado",
    name: "iPhone 11 reacondicionado",
    category: "celulares",
    brand: "Apple",
    phoneModelId: "pm_iphone11",
    warrantyMonths: 3,
    images: [img("iPhone 11")],
    variants: [
      { id: "var_ip11_64_negro_b", sku: "IP11-64-NEG-B-001", label: "64 GB · Negro · Grado B", attributes: { capacidad: "64 GB", color: "Negro" }, priceCop: 899_000, compareAtPriceCop: 990_000, stock: 1, condition: reac("B", 82), imei: "356789100000037", lowStockThreshold: 0 },
      { id: "var_ip11_128_blanco_a", sku: "IP11-128-BLA-A-001", label: "128 GB · Blanco · Grado A", attributes: { capacidad: "128 GB", color: "Blanco" }, priceCop: 1_049_000, stock: 1, condition: reac("A", 88), imei: "356789100000045", lowStockThreshold: 0 },
      { id: "var_ip11_64_rojo_c", sku: "IP11-64-ROJ-C-001", label: "64 GB · Rojo · Grado C", attributes: { capacidad: "64 GB", color: "Rojo" }, priceCop: 799_000, stock: 1, condition: reac("C", 80), imei: "356789100000052", lowStockThreshold: 0 },
    ],
    tags: ["iphone", "reacondicionado", "economico"],
    isFeatured: true,
    createdAt: day(1),
  },
  {
    id: "prd_iphone12_reac",
    slug: "iphone-12-reacondicionado",
    name: "iPhone 12 reacondicionado",
    category: "celulares",
    brand: "Apple",
    phoneModelId: "pm_iphone12",
    warrantyMonths: 3,
    images: [img("iPhone 12")],
    variants: [
      { id: "var_ip12_128_azul_a", sku: "IP12-128-AZU-A-001", label: "128 GB · Azul · Grado A", attributes: { capacidad: "128 GB", color: "Azul" }, priceCop: 1_299_000, stock: 1, condition: reac("A", 87), imei: "356789100000060", lowStockThreshold: 0 },
      { id: "var_ip12_64_negro_b", sku: "IP12-64-NEG-B-001", label: "64 GB · Negro · Grado B", attributes: { capacidad: "64 GB", color: "Negro" }, priceCop: 1_099_000, stock: 1, condition: reac("B", 84), imei: "356789100000078", lowStockThreshold: 0 },
    ],
    tags: ["iphone", "reacondicionado", "5g"],
    createdAt: day(2),
  },
  {
    id: "prd_iphone14_reac",
    slug: "iphone-14-reacondicionado",
    name: "iPhone 14 reacondicionado",
    category: "celulares",
    brand: "Apple",
    phoneModelId: "pm_iphone14",
    warrantyMonths: 6,
    images: [img("iPhone 14")],
    variants: [
      { id: "var_ip14_128_morado_a", sku: "IP14-128-MOR-A-001", label: "128 GB · Morado · Grado A", attributes: { capacidad: "128 GB", color: "Morado" }, priceCop: 2_199_000, compareAtPriceCop: 2_399_000, stock: 1, condition: reac("A", 93), imei: "356789100000086", lowStockThreshold: 0 },
    ],
    tags: ["iphone", "reacondicionado"],
    isFeatured: true,
    createdAt: day(3),
  },
  {
    id: "prd_iphone15_nuevo",
    slug: "iphone-15-nuevo",
    name: "iPhone 15",
    category: "celulares",
    brand: "Apple",
    phoneModelId: "pm_iphone15",
    warrantyMonths: 12,
    images: [img("iPhone 15")],
    variants: [
      { id: "var_ip15_128_negro", sku: "IP15-128-NEG", label: "128 GB · Negro", attributes: { capacidad: "128 GB", color: "Negro" }, priceCop: 3_699_000, stock: 2, condition: nuevo },
      { id: "var_ip15_128_rosa", sku: "IP15-128-ROS", label: "128 GB · Rosa", attributes: { capacidad: "128 GB", color: "Rosa" }, priceCop: 3_699_000, stock: 1, condition: nuevo },
      { id: "var_ip15_256_azul", sku: "IP15-256-AZU", label: "256 GB · Azul", attributes: { capacidad: "256 GB", color: "Azul" }, priceCop: 4_199_000, stock: 0, condition: nuevo },
    ],
    tags: ["iphone", "nuevo", "usb-c"],
    isFeatured: true,
    createdAt: day(4),
  },
  {
    id: "prd_iphone16_nuevo",
    slug: "iphone-16-nuevo",
    name: "iPhone 16",
    category: "celulares",
    brand: "Apple",
    phoneModelId: "pm_iphone16",
    warrantyMonths: 12,
    images: [img("iPhone 16")],
    variants: [
      { id: "var_ip16_128_blanco", sku: "IP16-128-BLA", label: "128 GB · Blanco", attributes: { capacidad: "128 GB", color: "Blanco" }, priceCop: 4_399_000, stock: 2, condition: nuevo },
      { id: "var_ip16_128_verde", sku: "IP16-128-VER", label: "128 GB · Verde azulado", attributes: { capacidad: "128 GB", color: "Verde azulado" }, priceCop: 4_399_000, stock: 1, condition: nuevo },
    ],
    tags: ["iphone", "nuevo", "usb-c"],
    createdAt: day(20),
  },
  {
    id: "prd_galaxya15_nuevo",
    slug: "samsung-galaxy-a15-nuevo",
    name: "Samsung Galaxy A15",
    category: "celulares",
    brand: "Samsung",
    phoneModelId: "pm_galaxya15",
    warrantyMonths: 12,
    images: [img("Galaxy A15")],
    variants: [
      { id: "var_a15_128_negro", sku: "A15-128-NEG", label: "128 GB · Negro", attributes: { capacidad: "128 GB", color: "Negro" }, priceCop: 649_000, compareAtPriceCop: 729_000, stock: 6, condition: nuevo },
      { id: "var_a15_128_azul", sku: "A15-128-AZU", label: "128 GB · Azul claro", attributes: { capacidad: "128 GB", color: "Azul claro" }, priceCop: 649_000, stock: 2, condition: nuevo },
    ],
    tags: ["samsung", "economico"],
    isFeatured: true,
    createdAt: day(5),
  },
  {
    id: "prd_galaxya25_nuevo",
    slug: "samsung-galaxy-a25-5g-nuevo",
    name: "Samsung Galaxy A25 5G",
    category: "celulares",
    brand: "Samsung",
    phoneModelId: "pm_galaxya25",
    warrantyMonths: 12,
    images: [img("Galaxy A25")],
    variants: [
      { id: "var_a25_256_negro", sku: "A25-256-NEG", label: "256 GB · Negro", attributes: { capacidad: "256 GB", color: "Negro" }, priceCop: 999_000, stock: 3, condition: nuevo },
    ],
    tags: ["samsung", "5g"],
    createdAt: day(6),
  },
  {
    id: "prd_galaxys24",
    slug: "samsung-galaxy-s24",
    name: "Samsung Galaxy S24",
    category: "celulares",
    brand: "Samsung",
    phoneModelId: "pm_galaxys24",
    warrantyMonths: 6,
    images: [img("Galaxy S24")],
    variants: [
      { id: "var_s24_256_negro_nuevo", sku: "S24-256-NEG", label: "256 GB · Negro · Nuevo", attributes: { capacidad: "256 GB", color: "Negro" }, priceCop: 3_499_000, stock: 1, condition: nuevo },
      { id: "var_s24_256_violeta_a", sku: "S24-256-VIO-A-001", label: "256 GB · Violeta · Grado A", attributes: { capacidad: "256 GB", color: "Violeta" }, priceCop: 2_599_000, stock: 1, condition: reac("A", 95), imei: "356789100000094", lowStockThreshold: 0 },
    ],
    tags: ["samsung", "gama alta"],
    isFeatured: true,
    createdAt: day(7),
  },
  {
    id: "prd_galaxya05s_nuevo",
    slug: "samsung-galaxy-a05s-nuevo",
    name: "Samsung Galaxy A05s",
    category: "celulares",
    brand: "Samsung",
    phoneModelId: "pm_galaxya05s",
    warrantyMonths: 12,
    images: [img("Galaxy A05s")],
    variants: [
      { id: "var_a05s_128_negro", sku: "A05S-128-NEG", label: "128 GB · Negro", attributes: { capacidad: "128 GB", color: "Negro" }, priceCop: 489_000, stock: 5, condition: nuevo },
    ],
    tags: ["samsung", "economico"],
    createdAt: day(8),
  },
  {
    id: "prd_redminote13_nuevo",
    slug: "xiaomi-redmi-note-13-nuevo",
    name: "Xiaomi Redmi Note 13",
    category: "celulares",
    brand: "Xiaomi",
    phoneModelId: "pm_redminote13",
    warrantyMonths: 12,
    images: [img("Redmi Note 13")],
    variants: [
      { id: "var_rn13_256_negro", sku: "RN13-256-NEG", label: "256 GB · Negro", attributes: { capacidad: "256 GB", color: "Negro" }, priceCop: 799_000, compareAtPriceCop: 899_000, stock: 4, condition: nuevo },
      { id: "var_rn13_256_verde", sku: "RN13-256-VER", label: "256 GB · Verde menta", attributes: { capacidad: "256 GB", color: "Verde menta" }, priceCop: 799_000, stock: 1, condition: nuevo },
    ],
    tags: ["xiaomi", "redmi"],
    isFeatured: true,
    createdAt: day(9),
  },
  {
    id: "prd_redmi13c_nuevo",
    slug: "xiaomi-redmi-13c-nuevo",
    name: "Xiaomi Redmi 13C",
    category: "celulares",
    brand: "Xiaomi",
    phoneModelId: "pm_redmi13c",
    warrantyMonths: 12,
    images: [img("Redmi 13C")],
    variants: [
      { id: "var_r13c_128_azul", sku: "R13C-128-AZU", label: "128 GB · Azul", attributes: { capacidad: "128 GB", color: "Azul" }, priceCop: 469_000, stock: 7, condition: nuevo },
    ],
    tags: ["xiaomi", "redmi", "economico"],
    createdAt: day(10),
  },
  {
    id: "prd_motog54_nuevo",
    slug: "motorola-moto-g54-5g-nuevo",
    name: "Motorola Moto G54 5G",
    category: "celulares",
    brand: "Motorola",
    phoneModelId: "pm_motog54",
    warrantyMonths: 12,
    images: [img("Moto G54")],
    variants: [
      { id: "var_g54_256_azul", sku: "G54-256-AZU", label: "256 GB · Azul", attributes: { capacidad: "256 GB", color: "Azul" }, priceCop: 749_000, stock: 3, condition: nuevo },
    ],
    tags: ["motorola", "5g"],
    createdAt: day(11),
  },
  {
    id: "prd_motog24_nuevo",
    slug: "motorola-moto-g24-nuevo",
    name: "Motorola Moto G24",
    category: "celulares",
    brand: "Motorola",
    phoneModelId: "pm_motog24",
    warrantyMonths: 12,
    images: [img("Moto G24")],
    variants: [
      { id: "var_g24_128_gris", sku: "G24-128-GRI", label: "128 GB · Gris", attributes: { capacidad: "128 GB", color: "Gris" }, priceCop: 529_000, stock: 0, condition: nuevo },
    ],
    tags: ["motorola", "economico"],
    createdAt: day(12),
  },

  // --- Forros -----------------------------------------------------------------
  {
    id: "prd_forro_silicona_ip15",
    slug: "forro-silicona-iphone-15",
    name: "Forro de silicona con felpa",
    description: "Silicona suave por fuera y felpa por dentro que no raya el celular.",
    category: "forros",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone15"],
    images: [img("Forro silicona iPhone 15")],
    variants: [
      v("var_forro_ip15_negro", "FOR-SIL-IP15-NEG", "Negro", 25_000, 10, { attributes: { color: "Negro" } }),
      v("var_forro_ip15_azul", "FOR-SIL-IP15-AZU", "Azul", 25_000, 6, { attributes: { color: "Azul" } }),
      v("var_forro_ip15_rosa", "FOR-SIL-IP15-ROS", "Rosa", 25_000, 2, { attributes: { color: "Rosa" } }),
    ],
    createdAt: day(3),
  },
  {
    id: "prd_forro_antichoque_ip11",
    slug: "forro-transparente-antichoque-iphone-11",
    name: "Forro transparente antichoque",
    description: "Esquinas reforzadas contra caídas. No se pone amarillo fácil.",
    category: "forros",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone11"],
    images: [img("Forro antichoque iPhone 11")],
    variants: [v("var_forro_ip11_transp", "FOR-ACH-IP11-TRA", "Transparente", 20_000, 15, { attributes: { color: "Transparente" } })],
    createdAt: day(2),
  },
  {
    id: "prd_forro_magsafe_ip16",
    slug: "forro-magsafe-iphone-16",
    name: "Forro MagSafe transparente",
    description: "Con imán para cargadores y soportes MagSafe.",
    category: "forros",
    brand: "Genérico",
    quality: "original",
    warrantyMonths: 1,
    compatibleModelIds: ["pm_iphone16"],
    images: [img("Forro MagSafe iPhone 16")],
    variants: [v("var_forro_ip16_magsafe", "FOR-MAG-IP16-TRA", "Transparente", 59_000, 5, { attributes: { color: "Transparente" } })],
    tags: ["magsafe"],
    createdAt: day(21),
  },
  {
    id: "prd_forro_antichoque_a15",
    slug: "forro-antichoque-galaxy-a15",
    name: "Forro antichoque con protector de cámara",
    category: "forros",
    brand: "Genérico",
    quality: "generico",
    compatibleModelIds: ["pm_galaxya15"],
    images: [img("Forro Galaxy A15")],
    variants: [
      v("var_forro_a15_negro", "FOR-ACH-A15-NEG", "Negro", 18_000, 12, { attributes: { color: "Negro" } }),
      v("var_forro_a15_transp", "FOR-ACH-A15-TRA", "Transparente", 18_000, 1, { attributes: { color: "Transparente" } }),
    ],
    createdAt: day(5),
  },
  {
    id: "prd_forro_silicona_a55",
    slug: "forro-silicona-galaxy-a55",
    name: "Forro de silicona Samsung",
    category: "forros",
    brand: "Samsung",
    quality: "original",
    compatibleModelIds: ["pm_galaxya55"],
    images: [img("Forro silicona A55")],
    variants: [v("var_forro_a55_lila", "FOR-SIL-A55-LIL", "Lila", 69_000, 3, { attributes: { color: "Lila" } })],
    createdAt: day(6),
  },
  {
    id: "prd_forro_billetera_rn13",
    slug: "forro-billetera-redmi-note-13",
    name: "Forro tipo billetera con tapa",
    description: "Con bolsillos para tarjetas y cierre magnético.",
    category: "forros",
    brand: "Genérico",
    quality: "generico",
    compatibleModelIds: ["pm_redminote13"],
    images: [img("Forro billetera Note 13")],
    variants: [v("var_forro_rn13_cafe", "FOR-BIL-RN13-CAF", "Café", 30_000, 4, { attributes: { color: "Café" } })],
    createdAt: day(9),
  },
  {
    id: "prd_forro_antichoque_g54",
    slug: "forro-antichoque-moto-g54",
    name: "Forro antichoque transparente",
    category: "forros",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_motog54"],
    images: [img("Forro Moto G54")],
    variants: [v("var_forro_g54_transp", "FOR-ACH-G54-TRA", "Transparente", 20_000, 8, { attributes: { color: "Transparente" } })],
    createdAt: day(11),
  },

  // --- Vidrios ----------------------------------------------------------------
  {
    id: "prd_vidrio_9d_ip11",
    slug: "vidrio-templado-9d-iphone-11",
    name: "Vidrio templado 9D",
    description: "Cubre toda la pantalla, borde negro. Incluye kit de instalación.",
    category: "vidrios",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone11"],
    images: [img("Vidrio 9D iPhone 11")],
    variants: [v("var_vidrio9d_ip11", "VID-9D-IP11", "9D borde negro", 15_000, 25, { attributes: { tipo: "9D" } })],
    createdAt: day(2),
  },
  {
    id: "prd_vidrio_ceramico_ip15_16",
    slug: "vidrio-ceramico-iphone-15-16",
    name: "Vidrio cerámico irrompible",
    description: "Flexible, no se astilla. Sirve para iPhone 15 y iPhone 16.",
    category: "vidrios",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone15", "pm_iphone16"],
    images: [img("Vidrio cerámico")],
    variants: [
      v("var_vidrioceram_ip15_16", "VID-CER-IP15", "Cerámico mate", 22_000, 18, { attributes: { tipo: "cerámico" } }),
      v("var_vidriopriv_ip15_16", "VID-PRIV-IP15", "Privacidad (antiespía)", 30_000, 2, { attributes: { tipo: "privacidad" } }),
    ],
    createdAt: day(4),
  },
  {
    id: "prd_vidrio_9d_a15_a25",
    slug: "vidrio-templado-9d-galaxy-a15-a25",
    name: "Vidrio templado 9D Samsung",
    description: "Para Galaxy A15 y A25 (misma pantalla de 6,5\").",
    category: "vidrios",
    brand: "Genérico",
    quality: "generico",
    compatibleModelIds: ["pm_galaxya15", "pm_galaxya25"],
    images: [img("Vidrio A15 A25")],
    variants: [v("var_vidrio9d_a15_a25", "VID-9D-A15", "9D borde negro", 12_000, 30, { attributes: { tipo: "9D" } })],
    createdAt: day(5),
  },
  {
    id: "prd_vidrio_privacidad_a55",
    slug: "vidrio-privacidad-galaxy-a55",
    name: "Vidrio de privacidad (antiespía)",
    description: "Solo se ve la pantalla de frente: ideal en el bus o el TransMilenio.",
    category: "vidrios",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_galaxya55"],
    images: [img("Vidrio privacidad A55")],
    variants: [v("var_vidriopriv_a55", "VID-PRIV-A55", "Privacidad", 28_000, 6, { attributes: { tipo: "privacidad" } })],
    createdAt: day(6),
  },
  {
    id: "prd_vidrio_rn13",
    slug: "vidrio-templado-redmi-note-13",
    name: "Vidrio templado 9D",
    category: "vidrios",
    brand: "Genérico",
    quality: "generico",
    compatibleModelIds: ["pm_redminote13", "pm_redminote14"],
    images: [img("Vidrio Note 13")],
    variants: [v("var_vidrio9d_rn13", "VID-9D-RN13", "9D borde negro", 12_000, 0, { attributes: { tipo: "9D" } })],
    createdAt: day(9),
  },
  {
    id: "prd_protector_camara_ip14_15",
    slug: "protector-camara-iphone-14-15",
    name: "Protector de lente de cámara",
    description: "Anillos de vidrio para cada lente. iPhone 14 y 15.",
    category: "vidrios",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone14", "pm_iphone15"],
    images: [img("Protector cámara")],
    variants: [v("var_protcam_ip14_15", "VID-CAM-IP14", "Anillos plateados", 18_000, 9, { attributes: { tipo: "cámara" } })],
    createdAt: day(13),
  },

  // --- Cargadores -------------------------------------------------------------
  {
    id: "prd_cargador_20w_iphone",
    slug: "cargador-iphone-20w-cable-lightning",
    name: "Cargador iPhone 20W + cable Lightning",
    description: "Carga rápida para iPhone 11 a 14. Cabezal USB-C y cable USB-C a Lightning de 1 m.",
    category: "cargadores",
    brand: "Apple",
    quality: "aaa",
    warrantyMonths: 3,
    compatibleModelIds: ["pm_iphone11", "pm_iphone12", "pm_iphone13", "pm_iphone14"],
    connector: "lightning",
    images: [img("Cargador 20W iPhone")],
    variants: [
      v("var_carg20w_aaa", "CARG-20W-LIG-AAA", "Calidad AAA", 45_000, 20, { attributes: { potencia: "20W" } }),
    ],
    tags: ["carga rapida", "lightning"],
    isFeatured: true,
    createdAt: day(3),
  },
  {
    id: "prd_cable_c_c",
    slug: "cable-usb-c-a-usb-c-trenzado",
    name: "Cable USB-C a USB-C trenzado 60W",
    description: "Sirve para iPhone 15/16, Samsung, Xiaomi, Motorola y cualquier equipo tipo C.",
    category: "cargadores",
    brand: "Genérico",
    quality: "aaa",
    warrantyMonths: 1,
    // Universal solo para celulares tipo C: con iPhone 14 (Lightning) ya no aparece.
    connector: "usb_c",
    images: [img("Cable tipo C")],
    variants: [
      v("var_cable_cc_1m", "CAB-CC-1M", "1 metro", 18_000, 40, { attributes: { largo: "1 m" } }),
      v("var_cable_cc_2m", "CAB-CC-2M", "2 metros", 25_000, 15, { attributes: { largo: "2 m" } }),
    ],
    tags: ["tipo c", "usb-c"],
    createdAt: day(4),
  },
  {
    id: "prd_cargador_carro",
    slug: "cargador-carro-doble-puerto",
    name: "Cargador para carro doble puerto",
    description: "Un puerto USB-C 30W y uno USB-A. Para cualquier celular.",
    category: "cargadores",
    brand: "Genérico",
    quality: "generico",
    images: [img("Cargador carro")],
    variants: [v("var_carg_carro", "CARG-CAR-2P", "USB-C + USB-A", 29_000, 10, { attributes: { potencia: "30W" } })],
    createdAt: day(14),
  },
  {
    id: "prd_powerbank_10000",
    slug: "power-bank-10000-mah",
    name: "Power bank 10.000 mAh carga rápida",
    category: "cargadores",
    brand: "Xiaomi",
    quality: "original",
    warrantyMonths: 6,
    images: [img("Power bank")],
    variants: [
      v("var_pb10k_negro", "PB-10K-NEG", "Negro", 89_000, 5, { attributes: { capacidad: "10.000 mAh", color: "Negro" } }),
      v("var_pb10k_blanco", "PB-10K-BLA", "Blanco", 89_000, 2, { attributes: { capacidad: "10.000 mAh", color: "Blanco" } }),
    ],
    tags: ["bateria externa"],
    createdAt: day(15),
  },

  // --- Audio ------------------------------------------------------------------
  {
    id: "prd_audifonos_tws",
    slug: "audifonos-inalambricos-bluetooth",
    name: "Audífonos inalámbricos Bluetooth",
    description: "Tipo botón con estuche de carga. Hasta 20 horas con el estuche.",
    category: "audio",
    brand: "Genérico",
    quality: "aaa",
    warrantyMonths: 1,
    images: [img("Audífonos inalámbricos")],
    variants: [v("var_tws_blanco", "AUD-TWS-BLA", "Blanco", 49_000, 14, { attributes: { color: "Blanco" } })],
    tags: ["audifonos", "bluetooth"],
    isFeatured: true,
    createdAt: day(16),
  },
  {
    id: "prd_audifonos_diadema",
    slug: "audifonos-diadema-bluetooth",
    name: "Audífonos de diadema Bluetooth",
    category: "audio",
    brand: "JBL",
    quality: "original",
    warrantyMonths: 6,
    images: [img("Audífonos diadema")],
    variants: [v("var_diadema_negro", "AUD-DIA-NEG", "Negro", 189_000, 3, { attributes: { color: "Negro" } })],
    tags: ["audifonos", "bluetooth"],
    createdAt: day(17),
  },
  {
    id: "prd_parlante_bt",
    slug: "parlante-bluetooth-portatil",
    name: "Parlante Bluetooth portátil resistente al agua",
    category: "audio",
    brand: "Genérico",
    quality: "aaa",
    warrantyMonths: 1,
    images: [img("Parlante Bluetooth")],
    variants: [
      v("var_parlante_negro", "PAR-BT-NEG", "Negro", 79_000, 4, { attributes: { color: "Negro" } }),
      v("var_parlante_azul", "PAR-BT-AZU", "Azul", 79_000, 0, { attributes: { color: "Azul" } }),
    ],
    tags: ["bluetooth"],
    createdAt: day(18),
  },

  // --- Gaming -----------------------------------------------------------------
  {
    id: "prd_control_ps4",
    slug: "control-ps4-inalambrico",
    name: "Control PS4 inalámbrico",
    description: "Compatible con PlayStation 4 y PC. Batería recargable.",
    category: "gaming",
    brand: "Genérico",
    quality: "aaa",
    warrantyMonths: 1,
    images: [img("Control PS4")],
    variants: [
      v("var_ps4_negro", "PS4-GEN-NEG", "Negro", 89_000, 8, { attributes: { color: "Negro" } }),
      v("var_ps4_camuflado", "PS4-GEN-CAM", "Camuflado", 95_000, 2, { attributes: { color: "Camuflado" } }),
    ],
    tags: ["control play 4", "ps4"],
    createdAt: day(19),
  },
  {
    id: "prd_control_xbox",
    slug: "control-xbox-series-inalambrico",
    name: "Control Xbox Series inalámbrico",
    category: "gaming",
    brand: "Microsoft",
    quality: "original",
    warrantyMonths: 6,
    images: [img("Control Xbox")],
    variants: [v("var_xbox_negro", "XBX-SER-NEG", "Negro carbón", 299_000, 2, { attributes: { color: "Negro" } })],
    tags: ["xbox"],
    createdAt: day(19),
  },
  {
    id: "prd_base_carga_ps5",
    slug: "base-carga-doble-control-ps5",
    name: "Base de carga doble para control PS5",
    category: "gaming",
    brand: "Genérico",
    quality: "generico",
    images: [img("Base carga PS5")],
    variants: [v("var_base_ps5", "PS5-BASE-2", "Blanca", 65_000, 6, { attributes: { color: "Blanco" } })],
    tags: ["control play 5", "ps5"],
    createdAt: day(20),
  },

  // --- Accesorios -------------------------------------------------------------
  {
    id: "prd_soporte_carro",
    slug: "soporte-celular-carro-magnetico",
    name: "Soporte magnético de celular para carro",
    description: "Para la rejilla del aire. Sirve para cualquier celular (incluye placa metálica).",
    category: "accesorios",
    brand: "Genérico",
    quality: "generico",
    images: [img("Soporte carro")],
    variants: [v("var_soporte_carro", "ACC-SOP-CAR", "Negro", 25_000, 11, { attributes: { color: "Negro" } })],
    createdAt: day(14),
  },
  {
    id: "prd_popsocket",
    slug: "agarradera-popsocket",
    name: "Agarradera tipo popsocket",
    category: "accesorios",
    brand: "Genérico",
    quality: "generico",
    images: [img("Popsocket")],
    variants: [
      v("var_pop_negro", "ACC-POP-NEG", "Negro", 8_000, 30, { attributes: { color: "Negro" } }),
      v("var_pop_dorado", "ACC-POP-DOR", "Dorado", 8_000, 1, { attributes: { color: "Dorado" } }),
    ],
    createdAt: day(15),
  },
  {
    id: "prd_tripode_aro",
    slug: "tripode-aro-de-luz",
    name: "Trípode con aro de luz LED",
    description: "Para videos, clases y transmisiones. Control Bluetooth incluido.",
    category: "accesorios",
    brand: "Genérico",
    quality: "aaa",
    warrantyMonths: 1,
    images: [img("Aro de luz")],
    variants: [v("var_tripode_aro", "ACC-ARO-26", "Aro 26 cm + trípode 2 m", 69_000, 4, { attributes: { tamano: "26 cm" } })],
    createdAt: day(18),
  },
];

/** Catálogo completo del seed. */
/** Las descripciones de descriptions.ts (fichas oficiales) tienen prioridad. */
export const seedProducts: SeedProduct[] = [...fromFixtures, ...extra].map((p) => ({
  ...p,
  description: productDescriptions[p.slug] ?? p.description,
}));

// ---------------------------------------------------------------------------
// Retoma (0.3.0): valor base por modelo y capacidad, equipo en perfecto estado.
// ILUSTRATIVOS (≈ 55–65 % del precio de reventa): el negocio los ajusta desde el panel (BIZ-07).
// ---------------------------------------------------------------------------

export const seedTradeInPrices: { phoneModelId: string; storages: [storageGb: number, baseValueCop: number][] }[] = [
  { phoneModelId: "pm_iphone11", storages: [[64, 550_000], [128, 620_000]] },
  { phoneModelId: "pm_iphone12", storages: [[64, 700_000], [128, 800_000]] },
  { phoneModelId: "pm_iphone13", storages: [[128, 1_000_000], [256, 1_150_000]] },
  { phoneModelId: "pm_iphone14", storages: [[128, 1_350_000], [256, 1_500_000]] },
  { phoneModelId: "pm_iphone15", storages: [[128, 1_900_000], [256, 2_100_000]] },
  { phoneModelId: "pm_iphone16", storages: [[128, 2_500_000], [256, 2_750_000]] },
  { phoneModelId: "pm_galaxya05s", storages: [[128, 150_000]] },
  { phoneModelId: "pm_galaxya15", storages: [[128, 250_000]] },
  { phoneModelId: "pm_galaxya25", storages: [[128, 380_000], [256, 430_000]] },
  { phoneModelId: "pm_galaxya55", storages: [[128, 750_000], [256, 850_000]] },
  { phoneModelId: "pm_galaxys24", storages: [[256, 1_800_000]] },
  { phoneModelId: "pm_redmi13c", storages: [[128, 150_000]] },
  { phoneModelId: "pm_redminote13", storages: [[256, 350_000]] },
  { phoneModelId: "pm_redminote14", storages: [[256, 450_000]] },
  { phoneModelId: "pm_motog24", storages: [[128, 180_000]] },
  { phoneModelId: "pm_motog54", storages: [[256, 300_000]] },
];
