"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import type { AdminProduct, Category, Connector, PhoneModel } from "@tienda-celu/contracts";
import { UNIVERSAL_CATEGORIES } from "@tienda-celu/contracts/compatibility";
import { createProductAction, updateProductAction } from "@/actions/admin";
import { Label, inputClass, selectClass } from "@/components/form/fields";
import { connectorLabel } from "@/lib/admin/labels";
import { categoryMeta, categoryOrder, qualityLabel } from "@/lib/categories";
import { Check, FormMessage, SubmitButton, intField, textField } from "./form-bits";
import { ModelPicker } from "./model-picker";
import { useAdminAction } from "./use-action";
import { VariantFields, readVariant } from "./variant-fields";

/**
 * Crear o editar un producto. Al crear se cargan también sus variantes; al editar, las
 * variantes se manejan aparte (VariantList). Si el usuario es staff, todo queda de solo lectura.
 */
export function ProductForm({
  product,
  phoneModels,
  canEdit,
}: {
  product?: AdminProduct;
  phoneModels: PhoneModel[];
  canEdit: boolean;
}) {
  const mode = product ? "edit" : "create";
  const router = useRouter();
  const [category, setCategory] = useState<Category>(product?.category ?? "celulares");
  const [compatible, setCompatible] = useState<string[]>(product?.compatibleModelIds ?? []);
  const [variantKeys, setVariantKeys] = useState<number[]>([0]);
  const { run, pending, error, done } = useAdminAction();
  const isPhone = category === "celulares";
  // El conector solo cuenta en cargadores, audio y accesorios sin modelos elegidos (regla del contrato).
  const usesConnector = (UNIVERSAL_CATEGORIES as readonly Category[]).includes(category);

  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        const images = String(fd.get("images") ?? "")
          .split(/\s+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((url) => ({ url, alt: textField(fd, "name") }));
        const tags = String(fd.get("tags") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const quality = textField(fd, "quality");
        const phoneModelId = textField(fd, "phoneModelId");
        const connector = textField(fd, "connector") as Connector | undefined;
        const fields = {
          name: textField(fd, "name"),
          slug: textField(fd, "slug"),
          brand: textField(fd, "brand"),
          category,
          description: String(fd.get("description") ?? "").trim(),
          quality: isPhone ? null : (quality ?? null),
          phoneModelId: isPhone ? (phoneModelId ?? null) : null,
          compatibleModelIds: isPhone ? [] : compatible,
          // null = no depende de un conector (también limpia el dato si cambió la categoría).
          connector: usesConnector ? (connector ?? null) : null,
          warrantyMonths: intField(fd, "warrantyMonths") ?? 0,
          images,
          tags,
          isFeatured: fd.get("isFeatured") === "on",
          isActive: fd.get("isActive") === "on",
        };
        if (mode === "edit" && product) {
          run(() => updateProductAction(product.id, fields), { success: "Producto guardado." });
        } else {
          const variants = variantKeys.map((k) => readVariant(fd, `v${k}.`, "create", fields.name));
          run(() => createProductAction({ ...fields, variants }), {
            refresh: false,
            onOk: (p) => router.push(`/admin/productos/${p.id}?nuevo=1`),
          });
        }
      }}
    >
      <fieldset disabled={!canEdit} className="space-y-4 rounded-xl border bg-card p-4">
        <legend className="sr-only">Datos del producto</legend>
        <div>
          <Label htmlFor="name">Nombre</Label>
          <input id="name" name="name" required minLength={2} maxLength={120} defaultValue={product?.name} placeholder="iPhone 13 reacondicionado" className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="category">Categoría</Label>
            <select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value as Category)} className={selectClass}>
              {categoryOrder.map((c) => (
                <option key={c} value={c}>
                  {categoryMeta[c].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="brand">Marca</Label>
            <input id="brand" name="brand" required maxLength={60} defaultValue={product?.brand} placeholder="Apple" className={inputClass} />
          </div>
        </div>

        {isPhone ? (
          <div>
            <Label htmlFor="phoneModelId">Modelo de celular</Label>
            <select id="phoneModelId" name="phoneModelId" defaultValue={product?.phoneModelId ?? ""} className={selectClass}>
              <option value="">Sin modelo</option>
              {phoneModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.brand} {m.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[12px] text-muted-foreground">Sirve para el filtro “¿Cuál es tu celular?” y la retoma.</p>
          </div>
        ) : (
          <>
            <div>
              <Label htmlFor="quality">Calidad</Label>
              <select id="quality" name="quality" defaultValue={product?.quality ?? "original"} className={selectClass}>
                {Object.entries(qualityLabel).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <ModelPicker models={phoneModels} selected={compatible} onChange={setCompatible} disabled={!canEdit} universal={usesConnector} />
            {usesConnector && (
              <div>
                <Label htmlFor="connector">Conector</Label>
                <select id="connector" name="connector" defaultValue={product?.connector ?? ""} className={selectClass}>
                  <option value="">No depende de un conector</option>
                  {Object.entries(connectorLabel).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  Para cables, cargadores con cable y audífonos de cable. Si no eliges celulares arriba, solo se muestra a los que
                  tienen este conector (un cable USB-C no le sale a un iPhone 14).
                </p>
              </div>
            )}
          </>
        )}

        <div>
          <Label htmlFor="description" optional>
            Descripción
          </Label>
          <textarea
            id="description"
            name="description"
            rows={4}
            maxLength={4000}
            defaultValue={product?.description}
            className={`${inputClass} h-auto py-2.5`}
            placeholder="Qué incluye, garantía, detalles de la unidad…"
          />
        </div>
        <div>
          <Label htmlFor="images">Fotos (un link por línea)</Label>
          <textarea
            id="images"
            name="images"
            rows={3}
            required
            defaultValue={product?.images.map((i) => i.url).join("\n")}
            className={`${inputClass} h-auto py-2.5 font-mono text-[12.5px]`}
            placeholder="https://…/foto-frente.jpg"
          />
          <p className="mt-1 text-[12px] text-muted-foreground">La primera es la portada. Subir fotos desde el celular llegará con el almacenamiento de imágenes.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="warrantyMonths">Garantía (meses)</Label>
            <input id="warrantyMonths" name="warrantyMonths" inputMode="numeric" defaultValue={product?.warrantyMonths ?? (isPhone ? 3 : 0)} className={inputClass} />
          </div>
          <div>
            <Label htmlFor="slug" optional>
              Dirección web
            </Label>
            <input id="slug" name="slug" defaultValue={product?.slug} placeholder="Se crea del nombre" pattern="[a-z0-9]+(-[a-z0-9]+)*" className={inputClass} />
          </div>
        </div>
        <div>
          <Label htmlFor="tags" optional>
            Palabras de búsqueda (separadas por coma)
          </Label>
          <input id="tags" name="tags" defaultValue={product?.tags.join(", ")} placeholder="iphone, ip 13, usado" className={inputClass} />
        </div>
        <div className="grid gap-1 sm:grid-cols-2">
          <Check name="isActive" label="Visible en la tienda" defaultChecked={product?.isActive ?? true} />
          <Check name="isFeatured" label="Destacado en el inicio" defaultChecked={product?.isFeatured ?? false} />
        </div>
      </fieldset>

      {mode === "create" && (
        <section className="space-y-3">
          <div>
            <h2 className="text-[15px] font-bold">Variantes</h2>
            <p className="text-[12.5px] text-muted-foreground">Cada capacidad, color o unidad reacondicionada con su precio y stock.</p>
          </div>
          {variantKeys.map((k, idx) => (
            <div key={k} className="rounded-xl border bg-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-bold text-muted-foreground">Variante {idx + 1}</p>
                {variantKeys.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setVariantKeys(variantKeys.filter((x) => x !== k))}
                    className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="size-4" aria-hidden /> Quitar
                  </button>
                )}
              </div>
              <VariantFields prefix={`v${k}.`} mode="create" />
            </div>
          ))}
          <button
            type="button"
            onClick={() => setVariantKeys([...variantKeys, Math.max(...variantKeys) + 1])}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed text-sm font-semibold text-primary hover:bg-accent"
          >
            <Plus className="size-4" aria-hidden /> Otra variante
          </button>
        </section>
      )}

      {canEdit && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 space-y-2 rounded-xl bg-background/95 py-2 backdrop-blur md:bottom-2">
          <FormMessage error={error} done={done} />
          <SubmitButton pending={pending} className="w-full">
            {mode === "create" ? "Crear producto" : "Guardar cambios"}
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
