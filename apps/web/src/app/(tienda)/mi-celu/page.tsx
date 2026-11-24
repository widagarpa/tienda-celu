import type { Metadata } from "next";
import { MyPhoneView } from "@/components/my-phone/my-phone-view";
import { listCatalogForHome, listPhoneModels } from "@/lib/api";
import { toCard } from "@/lib/product-helpers";

export const metadata: Metadata = {
  title: "Mi celu",
  description: "Elige tu modelo de celular y mira los forros, vidrios templados y cargadores que le sirven.",
};

/** WEB-05: el cliente guarda su modelo y ve todo lo compatible, por categoría. */
export default async function MiCeluPage() {
  const [models, catalog] = await Promise.all([listPhoneModels(), listCatalogForHome(60)]);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:pt-6">
      <MyPhoneView
        models={models.items.map(({ id, slug, name, brand, aliases, connector }) => ({
          id,
          slug,
          name,
          brand,
          aliases,
          connector: connector ?? null,
        }))}
        products={catalog.map(toCard)}
      />
    </div>
  );
}
