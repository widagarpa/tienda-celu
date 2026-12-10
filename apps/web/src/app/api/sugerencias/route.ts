import { z } from "zod";
import { listAllProducts, listPhoneModels } from "@/lib/api";
import { toCard, type CatalogItem } from "@/lib/product-helpers";
import { ACCESSORY_ORDER, PROTECTION, accessoriesForModel, oneOfEach } from "@/lib/related";
import type { CartSuggestions } from "@/lib/cart-suggestions";

const Query = z.object({
  variantes: z
    .array(z.string().regex(/^[\w-]{1,64}$/))
    .min(1)
    .max(20),
  limite: z.coerce.number().int().min(1).max(8).default(4),
});

/**
 * GET /api/sugerencias?variante=<id>[&variante=…]&limite=<n>
 *
 * Qué más ofrecer según lo que hay en el carrito (carrito y checkout):
 * - Con un celular (o accesorios de un solo modelo): accesorios disponibles para ese modelo, como en la
 *   ficha ("Protégelo desde el primer día"). Primero las categorías que todavía no lleva.
 * - Sin modelo conocido (o sin accesorios para él): accesorios disponibles, primero de su marca y genéricos.
 * Nunca repite un producto que ya está en el carrito.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const parsed = Query.safeParse({
    variantes: params.getAll("variante"),
    limite: params.get("limite") || undefined,
  });
  if (!parsed.success) return Response.json({ error: "Parámetros inválidos" }, { status: 400 });
  const { variantes, limite } = parsed.data;

  try {
    const [catalog, models] = await Promise.all([listAllProducts(), listPhoneModels()]);
    const wanted = new Set(variantes);
    const inCart = catalog.filter((p) => p.variants.some((v) => wanted.has(v.id)));
    const inCartIds = new Set(inCart.map((p) => p.id));
    const inCartCategories = new Set(inCart.map((p) => p.category));

    const phone = inCart.find((p) => p.category === "celulares" && p.phoneModelId);
    const modelId = phone?.phoneModelId ?? inCart.find((p) => p.compatibleModelIds.length === 1)?.compatibleModelIds[0];
    const model = models.items.find((m) => m.id === modelId);

    // Sin modelo (o sin accesorios para él): accesorios disponibles, primero los de la misma marca y genéricos,
    // y los más baratos primero (se suman fácil a la compra).
    const brand = model?.brand ?? inCart[0]?.brand;
    const rank = (p: CatalogItem) => (p.brand === brand ? 0 : p.brand === "Genérico" ? 1 : 2);
    const byModel = model ? await accessoriesForModel(model.id, model.brand) : [];
    const pool =
      byModel.length > 0
        ? byModel
        : oneOfEach(
            catalog
              .filter((p) => p.inStock && ACCESSORY_ORDER.includes(p.category))
              .sort((a, b) => rank(a) - rank(b) || a.minPriceCop - b.minPriceCop),
          );
    const fresh = pool.filter((p) => !inCartIds.has(p.id));
    // Si ya lleva estuche, primero vidrio, cargador…; lo de la misma categoría queda de último.
    const items = [...fresh.filter((p) => !inCartCategories.has(p.category)), ...fresh.filter((p) => inCartCategories.has(p.category))]
      .slice(0, limite)
      .map(toCard);

    const protects = items.some((p) => PROTECTION.includes(p.category));
    const title =
      byModel.length === 0
        ? "Completa tu compra"
        : phone && protects
          ? `Protege tu ${model!.name} desde el primer día`
          : `Para tu ${model!.name}`;
    const body: CartSuggestions = { title, items };
    return Response.json(body, {
      headers: { "cache-control": "public, max-age=60" },
    });
  } catch {
    return Response.json({ error: "No pudimos cargar las sugerencias" }, { status: 502 });
  }
}
