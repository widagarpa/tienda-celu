/**
 * Datos de ejemplo que CUMPLEN el contrato. Los usa:
 * - el front, como base de los mocks MSW;
 * - el back, como punto de partida del seed (API-10);
 * - los tests de este paquete, para comprobar que los esquemas aceptan casos reales.
 * Precios ilustrativos en COP. Imágenes de relleno.
 */
import type { z } from "zod";
import type { PhoneModel, Product } from "./catalog.ts";

const img = (text: string) => ({
  url: `https://placehold.co/800x800/png?text=${encodeURIComponent(text)}`,
  alt: text,
});

export const phoneModels: z.input<typeof PhoneModel>[] = [
  { id: "pm_iphone13", slug: "iphone-13", brand: "Apple", name: "iPhone 13", aliases: ["ip 13", "iphone13"], releaseYear: 2021, connector: "lightning" },
  { id: "pm_iphone15", slug: "iphone-15", brand: "Apple", name: "iPhone 15", aliases: ["ip 15", "iphone15"], releaseYear: 2023, connector: "usb_c" },
  { id: "pm_galaxya55", slug: "galaxy-a55", brand: "Samsung", name: "Galaxy A55", aliases: ["a55", "samsung a55"], releaseYear: 2024, connector: "usb_c" },
  { id: "pm_redminote13", slug: "redmi-note-13", brand: "Xiaomi", name: "Redmi Note 13", aliases: ["note 13", "redmi 13"], releaseYear: 2024, connector: "usb_c" },
];

const CREATED = "2026-11-21T12:00:00-05:00";

export const products: z.input<typeof Product>[] = [
  {
    id: "prd_iphone13_reac",
    slug: "iphone-13-reacondicionado",
    name: "iPhone 13 reacondicionado",
    description: "Revisado y probado. Incluye cable. Garantía de tienda.",
    category: "celulares",
    brand: "Apple",
    phoneModelId: "pm_iphone13",
    warrantyMonths: 3,
    images: [img("iPhone 13")],
    variants: [
      {
        id: "var_ip13_128_negro_a",
        sku: "IP13-128-NEG-A-001",
        label: "128 GB · Negro · Grado A",
        attributes: { capacidad: "128 GB", color: "Negro" },
        priceCop: 1_650_000,
        compareAtPriceCop: 1_800_000,
        stock: 1,
        condition: { type: "reacondicionado", grade: "A", batteryHealth: 89 },
      },
      {
        id: "var_ip13_128_azul_b",
        sku: "IP13-128-AZU-B-001",
        label: "128 GB · Azul · Grado B",
        attributes: { capacidad: "128 GB", color: "Azul" },
        priceCop: 1_450_000,
        stock: 1,
        condition: { type: "reacondicionado", grade: "B", batteryHealth: 84 },
      },
    ],
    tags: ["iphone", "reacondicionado"],
    isFeatured: true,
    createdAt: CREATED,
  },
  {
    id: "prd_galaxya55_nuevo",
    slug: "samsung-galaxy-a55-nuevo",
    name: "Samsung Galaxy A55",
    category: "celulares",
    brand: "Samsung",
    phoneModelId: "pm_galaxya55",
    warrantyMonths: 12,
    images: [img("Galaxy A55")],
    variants: [
      {
        id: "var_a55_256_azul",
        sku: "A55-256-AZU",
        label: "256 GB · Azul",
        attributes: { capacidad: "256 GB", color: "Azul" },
        priceCop: 1_599_000,
        stock: 4,
        condition: { type: "nuevo" },
      },
    ],
    isFeatured: true,
    createdAt: CREATED,
  },
  {
    id: "prd_forro_silicona_ip13",
    slug: "forro-silicona-iphone-13",
    name: "Estuche de silicona con felpa",
    category: "forros",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone13"],
    images: [img("Estuche silicona")],
    variants: [
      { id: "var_forro_ip13_negro", sku: "FOR-SIL-IP13-NEG", label: "Negro", attributes: { color: "Negro" }, priceCop: 25_000, stock: 12, condition: { type: "nuevo" } },
      { id: "var_forro_ip13_lila", sku: "FOR-SIL-IP13-LIL", label: "Lila", attributes: { color: "Lila" }, priceCop: 25_000, stock: 0, condition: { type: "nuevo" } },
    ],
    createdAt: CREATED,
  },
  {
    id: "prd_vidrio_9d_ip13_14",
    slug: "vidrio-templado-9d-iphone-13-14",
    name: "Vidrio templado 9D",
    description: "Cubre toda la pantalla. Compatible con iPhone 13 y 13 Pro.",
    category: "vidrios",
    brand: "Genérico",
    quality: "aaa",
    compatibleModelIds: ["pm_iphone13"],
    images: [img("Vidrio 9D")],
    variants: [
      { id: "var_vidrio9d_ip13", sku: "VID-9D-IP13", label: "9D borde negro", attributes: { tipo: "9D" }, priceCop: 15_000, stock: 30, condition: { type: "nuevo" } },
      { id: "var_vidrio_priv_ip13", sku: "VID-PRIV-IP13", label: "Privacidad (antiespía)", attributes: { tipo: "privacidad" }, priceCop: 28_000, stock: 8, condition: { type: "nuevo" } },
    ],
    createdAt: CREATED,
  },
  {
    id: "prd_control_ps5",
    slug: "control-ps5-dualsense",
    name: "Control PS5 DualSense",
    category: "gaming",
    brand: "Sony",
    quality: "original",
    warrantyMonths: 6,
    images: [img("Control PS5")],
    variants: [
      { id: "var_ps5_blanco", sku: "PS5-DS-BLA", label: "Blanco", attributes: { color: "Blanco" }, priceCop: 329_000, compareAtPriceCop: 359_000, stock: 3, condition: { type: "nuevo" } },
    ],
    tags: ["control play 5", "ps5"],
    isFeatured: true,
    createdAt: CREATED,
  },
  {
    id: "prd_cargador_25w_tipoc",
    slug: "cargador-carga-rapida-25w-tipo-c",
    name: "Cargador carga rápida 25W tipo C",
    description: "Compatible con Samsung y cualquier celular con USB-C.",
    category: "cargadores",
    brand: "Samsung",
    quality: "original",
    warrantyMonths: 3,
    compatibleModelIds: [],
    connector: "usb_c",
    images: [img("Cargador 25W")],
    variants: [
      { id: "var_carg25w", sku: "CARG-25W-C", label: "Cabezal + cable C a C", attributes: { potencia: "25W" }, priceCop: 59_000, stock: 15, condition: { type: "nuevo" } },
    ],
    createdAt: CREATED,
  },
];
