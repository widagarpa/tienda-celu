// Cada módulo exporta el esquema zod y un tipo TS con el mismo nombre:
//   import { Product } from "@tienda-celu/contracts";
//   Product.parse(data)            → valida (esquema)
//   const p: Product = ...         → tipa (forma ya validada, con defaults)
// Para cuerpos de petición (lo que se envía) se exportan como z.input.
export * from "./primitives.ts";
export * from "./catalog.ts";
export * from "./compatibility.ts";
export * from "./subcategories.ts";
export * from "./images.ts";
export * from "./orders.ts";
export * from "./chat.ts";
export * from "./errors.ts";
export * from "./endpoints.ts";
export * from "./admin.ts";
export * from "./tradein.ts";
export * from "./payments.ts";
export * from "./client-ip.ts";
export * from "./tradein-pricing.ts";
