import type { Metadata } from "next";
import { MyPhoneView } from "@/components/my-phone/my-phone-view";
import { listPhoneModels } from "@/lib/api";

export const metadata: Metadata = {
  title: "Mi celu",
  description: "Elige tu modelo de celular y mira los estuches, vidrios templados y cargadores que le sirven.",
};

/**
 * WEB-05: el cliente guarda su modelo y ve todo lo compatible, por categoría. Los productos los pide
 * el navegador a /api/productos al elegir el modelo (filtra la API, con todo el catálogo).
 */
export default async function MiCeluPage() {
  const models = await listPhoneModels();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:pt-6">
      <MyPhoneView models={models.items.map(({ id, slug, name, brand, aliases }) => ({ id, slug, name, brand, aliases }))} />
    </div>
  );
}
