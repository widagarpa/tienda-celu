import "server-only";
import { Category } from "@tienda-celu/contracts";
import { categoryOrder } from "@/lib/categories";

/**
 * Las categorías que acepta el contrato instalado (0.13.0: 7; 0.14.0: 12), en el orden de la tienda.
 * Para el panel, que también ofrece las categorías sin productos: con 0.13.0 nadie puede elegir
 * "Tablets" y recibir un 400 de la API. Solo en el servidor: el esquema del contrato trae zod, que no
 * debe llegar al navegador.
 */
export const contractCategories: Category[] = categoryOrder.filter((c): c is Category =>
  (Category.options as readonly string[]).includes(c),
);
