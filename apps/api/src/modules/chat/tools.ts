/**
 * Herramientas del asistente (IA-02): todo lo que dice de productos, precios, stock y retoma sale de aquí,
 * consultado en vivo con los mismos servicios que usa la API. El modelo nunca ve la base directo.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { PrismaClient } from "@prisma/client";
import {
  Category,
  ConditionType,
  ProductListQuery,
  type Product,
  type ProductListResponse,
  type ProductSummary,
  type TradeInModel,
} from "@tienda-celu/contracts";
import { z } from "zod";
import { normalize } from "../../lib/text.ts";
import { getProductBySlug, listProducts } from "../catalog/service.ts";
import { listTradeInModels } from "../tradein/service.ts";

/** Lo que las herramientas leen de la tienda. En pruebas se reemplaza por datos fijos. */
export type ChatData = {
  searchProducts(q: z.input<typeof ProductListQuery>): Promise<ProductListResponse>;
  getProduct(slug: string): Promise<Product | null>;
  phoneModelNames(ids: string[]): Promise<string[]>;
  tradeInModels(): Promise<TradeInModel[]>;
};

export function dbChatData(db: PrismaClient): ChatData {
  return {
    searchProducts: (q) => listProducts(db, ProductListQuery.parse(q)),
    getProduct: (slug) => getProductBySlug(db, slug),
    phoneModelNames: async (ids) =>
      ids.length === 0
        ? []
        : (await db.phoneModel.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: "asc" } })).map((m) => m.name),
    tradeInModels: () => listTradeInModels(db),
  };
}

const SearchInput = z.object({
  texto: z.string().trim().max(100).optional(),
  categoria: Category.optional(),
  condicion: ConditionType.optional(),
  precio_max: z.number().int().positive().optional(),
});
const ProductInput = z.object({ slug: z.string().trim().min(1).max(120) });
const TradeInInput = z.object({ modelo: z.string().trim().min(1).max(60) });
const HandoffInput = z.object({ motivo: z.string().trim().min(1).max(200), resumen: z.string().trim().max(500).default("") });

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "buscar_productos",
    description:
      "Busca en el catálogo actual de Tienda Celu. Devuelve productos con precio, stock y slug. Úsala SIEMPRE antes de hablar de un producto, precio, disponibilidad o compatibilidad. El texto entiende modelos de celular ('estuche iphone 13', 'cargador a05s' trae lo que le sirve a ese modelo) y sinónimos (funda, case, mica, play, usado).",
    input_schema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Palabras de búsqueda, ej. 'iphone 13', 'vidrio templado a15', 'control play 5'." },
        categoria: { type: "string", enum: Category.options, description: "Filtro opcional. Estuches/fundas = 'forros'." },
        condicion: { type: "string", enum: ConditionType.options, description: "'reacondicionado' = usado." },
        precio_max: { type: "integer", description: "Precio máximo en pesos colombianos, entero." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "ver_producto",
    description:
      "Detalle de un producto por su slug: cada variante (capacidad, color, condición, grado y batería si es usado) con precio y unidades, garantía en meses y con qué celulares es compatible.",
    input_schema: {
      type: "object",
      properties: { slug: { type: "string" } },
      required: ["slug"],
      additionalProperties: false,
    },
  },
  {
    name: "valores_retoma",
    description:
      "Valor MÁXIMO que la tienda da por un celular usado en retoma (parte de pago), por capacidad, si el equipo está perfecto. El valor real se calcula en /retoma y se confirma en la tienda.",
    input_schema: {
      type: "object",
      properties: { modelo: { type: "string", description: "Modelo del celular del cliente, ej. 'iPhone 12'." } },
      required: ["modelo"],
      additionalProperties: false,
    },
  },
  {
    name: "pasar_a_humano",
    description:
      "Muestra al cliente un botón para seguir por WhatsApp con una persona de la tienda. Úsala cuando no sepas la respuesta, la herramienta no traiga el dato, el cliente quiera negociar, apartar, hacer un reclamo, preguntar por un pedido, o lo pida.",
    input_schema: {
      type: "object",
      properties: {
        motivo: { type: "string", description: "Por qué pasa a una persona (corto)." },
        resumen: { type: "string", description: "Lo que el cliente necesita, para que la persona no tenga que preguntar de nuevo." },
      },
      required: ["motivo"],
      additionalProperties: false,
    },
  },
];

/** Lo que dejan las herramientas en un turno: precios vistos (para el control de precios) y productos para tarjetas. */
export type TurnFacts = {
  prices: Set<number>;
  products: Map<string, ProductSummary>;
  handoff?: { motivo: string; resumen: string };
};

export const newTurnFacts = (): TurnFacts => ({ prices: new Set(), products: new Map() });

type ToolOutput = { content: string; isError?: boolean };

const condLabel = (c: Product["variants"][number]["condition"]) =>
  c.type === "nuevo" ? "nuevo" : `usado grado ${c.grade}, batería ${c.batteryHealth} %`;

export async function runTool(data: ChatData, facts: TurnFacts, name: string, input: unknown): Promise<ToolOutput> {
  // El modelo puede mandar entradas raras: se validan antes de tocar la base.
  switch (name) {
    case "buscar_productos": {
      const p = SearchInput.safeParse(input);
      if (!p.success) return { content: "Entrada inválida", isError: true };
      const res = await data.searchProducts({
        q: p.data.texto || undefined,
        category: p.data.categoria,
        condition: p.data.condicion,
        maxPriceCop: p.data.precio_max,
        pageSize: 8,
      });
      const items = res.items.length ? res.items : (res.suggestions ?? []);
      for (const s of items) {
        facts.products.set(s.slug, s);
        facts.prices.add(s.minPriceCop);
        if (s.compareAtPriceCop) facts.prices.add(s.compareAtPriceCop);
        for (const v of s.variants ?? []) {
          facts.prices.add(v.priceCop);
          if (v.compareAtPriceCop) facts.prices.add(v.compareAtPriceCop);
        }
      }
      return {
        content: JSON.stringify({
          total: res.total,
          ...(res.items.length === 0 && items.length ? { aviso: "Sin resultados exactos; estos se parecen." } : {}),
          productos: items.map((s) => ({
            slug: s.slug,
            nombre: s.name,
            categoria: s.category,
            precioDesde: s.minPriceCop,
            ...(s.compareAtPriceCop ? { precioAntes: s.compareAtPriceCop } : {}),
            disponible: s.inStock,
            variantes: s.variants?.map((v) => ({ nombre: v.label, precio: v.priceCop, unidades: v.stock, condicion: condLabel(v.condition) })),
          })),
        }),
      };
    }
    case "ver_producto": {
      const p = ProductInput.safeParse(input);
      if (!p.success) return { content: "Entrada inválida", isError: true };
      const product = await data.getProduct(p.data.slug);
      if (!product) return { content: "No existe un producto con ese slug. Búscalo con buscar_productos.", isError: true };
      const variants = product.variants;
      for (const v of variants) {
        facts.prices.add(v.priceCop);
        if (v.compareAtPriceCop) facts.prices.add(v.compareAtPriceCop);
      }
      const minPrice = Math.min(...variants.map((v) => v.priceCop));
      facts.products.set(product.slug, {
        id: product.id,
        slug: product.slug,
        name: product.name,
        category: product.category,
        subcategory: product.subcategory,
        brand: product.brand,
        quality: product.quality,
        imageUrl: product.images[0]!.url,
        minPriceCop: minPrice,
        inStock: variants.some((v) => v.stock > 0),
        conditions: [...new Set(variants.map((v) => v.condition.type))],
        isFeatured: product.isFeatured,
      });
      const compatibles = await data.phoneModelNames(product.compatibleModelIds);
      return {
        content: JSON.stringify({
          slug: product.slug,
          nombre: product.name,
          marca: product.brand,
          descripcion: product.description.slice(0, 600),
          garantiaMeses: product.warrantyMonths,
          compatibleCon:
            product.category === "celulares" ? undefined : compatibles.length ? compatibles : "universal (no depende del modelo, salvo el conector)",
          conector: product.connector,
          variantes: variants.map((v) => ({
            nombre: v.label,
            precio: v.priceCop,
            ...(v.compareAtPriceCop ? { precioAntes: v.compareAtPriceCop } : {}),
            unidades: v.stock,
            condicion: condLabel(v.condition),
          })),
        }),
      };
    }
    case "valores_retoma": {
      const p = TradeInInput.safeParse(input);
      if (!p.success) return { content: "Entrada inválida", isError: true };
      const wanted = normalize(p.data.modelo).replace(/\s+/g, " ");
      const models = await data.tradeInModels();
      const exact = models.filter((m) => normalize(m.name) === wanted || normalize(`${m.brand} ${m.name}`) === wanted);
      const found = exact.length ? exact : models.filter((m) => normalize(`${m.brand} ${m.name}`).includes(wanted)).slice(0, 5);
      for (const m of found) for (const s of m.storages) facts.prices.add(s.maxValueCop);
      if (found.length === 0) return { content: JSON.stringify({ recibimos: false, nota: "Ese modelo no está en la lista de retoma." }) };
      return {
        content: JSON.stringify({
          modelos: found.map((m) => ({ modelo: m.name, valoresMaximos: m.storages.map((s) => ({ gb: s.storageGb, hasta: s.maxValueCop })) })),
        }),
      };
    }
    case "pasar_a_humano": {
      const p = HandoffInput.safeParse(input);
      if (!p.success) return { content: "Entrada inválida", isError: true };
      facts.handoff = p.data;
      return { content: "Listo: el cliente ya ve el botón de WhatsApp. Despídete en una frase corta." };
    }
    default:
      return { content: `Herramienta desconocida: ${name}`, isError: true };
  }
}
