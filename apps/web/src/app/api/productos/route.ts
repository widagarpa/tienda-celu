import { z } from "zod";
import { Category } from "@tienda-celu/contracts";
import { listProducts, toCatalogItems } from "@/lib/api";
import { toCard } from "@/lib/product-helpers";
import type { ProductGroup, ProductGroupsResponse } from "@/lib/product-groups";

const Query = z.object({
  /** id (o slug) del modelo de celular. */
  modelo: z.string().trim().regex(/^[\w-]{1,64}$/).optional(),
  categorias: z.array(Category).max(8),
  limite: z.coerce.number().int().min(1).max(60).default(24),
});

/**
 * GET /api/productos?modelo=<id>&categoria=<c>[&categoria=…]&limite=<n>
 *
 * Tarjetas para un modelo de celular y/o categorías, con el total de cada grupo (lib/product-groups.ts).
 * La API filtra con la misma regla de compatibilidad que la web (por modelo y conector). Sin
 * categoría devuelve un solo grupo con todo lo del modelo. El navegador nunca llama a la API
 * directo: esta ruta corre en el servidor de Next, y cada consulta queda en la caché del catálogo.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const parsed = Query.safeParse({
    modelo: params.get("modelo") || undefined,
    categorias: params.getAll("categoria"),
    limite: params.get("limite") || undefined,
  });
  if (!parsed.success) return Response.json({ error: "Parámetros inválidos" }, { status: 400 });
  const { modelo, categorias, limite } = parsed.data;

  try {
    const groups: ProductGroup[] = await Promise.all(
      (categorias.length > 0 ? categorias : [undefined]).map(async (category) => {
        const page = await listProducts({ phoneModelId: modelo, category, pageSize: limite });
        return { category: category ?? null, total: page.total, items: (await toCatalogItems(page.items)).map(toCard) };
      }),
    );
    const body: ProductGroupsResponse = { groups };
    return Response.json(body, { headers: { "cache-control": "public, max-age=60" } });
  } catch {
    return Response.json({ error: "No pudimos cargar los productos" }, { status: 502 });
  }
}
