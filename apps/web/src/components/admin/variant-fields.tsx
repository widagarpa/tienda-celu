"use client";

import { useState } from "react";
import type { AdminVariant, Condition } from "@tienda-celu/contracts";
import { Label, inputClass, selectClass } from "@/components/form/fields";
import { Check, intField, textField } from "./form-bits";
import { PhotoField, readPhotos } from "./photo-field";

/**
 * Campos de una variante (unidad vendible). Se usan en "nuevo producto" (varias a la vez,
 * con prefijo) y al editar o agregar una variante.
 */
export function VariantFields({
  prefix = "",
  variant,
  mode,
  uploads,
}: {
  prefix?: string;
  variant?: AdminVariant;
  mode: "create" | "edit";
  /** Con esto aparecen las fotos propias de la variante (WEB-06). */
  uploads?: { enabled: boolean; reason?: string };
}) {
  const [type, setType] = useState<Condition["type"]>(variant?.condition.type ?? "nuevo");
  const n = (k: string) => `${prefix}${k}`;
  const refurb = variant?.condition.type === "reacondicionado" ? variant.condition : undefined;

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <Label htmlFor={n("label")}>Nombre visible</Label>
        <input id={n("label")} name={n("label")} required maxLength={120} defaultValue={variant?.label} placeholder="128 GB · Negro · Grado A" className={inputClass} />
      </div>
      <div>
        <Label htmlFor={n("priceCop")}>Precio</Label>
        <input id={n("priceCop")} name={n("priceCop")} required inputMode="numeric" defaultValue={variant?.priceCop} placeholder="1650000" className={inputClass} />
      </div>
      <div>
        <Label htmlFor={n("compareAtPriceCop")} optional>
          Precio antes
        </Label>
        <input
          id={n("compareAtPriceCop")}
          name={n("compareAtPriceCop")}
          inputMode="numeric"
          defaultValue={variant?.compareAtPriceCop}
          placeholder="Para mostrar oferta"
          className={inputClass}
        />
      </div>
      <div>
        <Label htmlFor={n("sku")} optional>
          SKU
        </Label>
        <input id={n("sku")} name={n("sku")} maxLength={64} defaultValue={variant?.sku} placeholder="Vacío: se crea solo" className={inputClass} />
      </div>
      {mode === "create" ? (
        <div>
          <Label htmlFor={n("stock")}>Unidades</Label>
          <input id={n("stock")} name={n("stock")} inputMode="numeric" defaultValue={0} className={inputClass} />
        </div>
      ) : (
        <div>
          <Label htmlFor={n("lowStockThreshold")}>Alerta con</Label>
          <input id={n("lowStockThreshold")} name={n("lowStockThreshold")} inputMode="numeric" defaultValue={variant?.lowStockThreshold} className={inputClass} />
        </div>
      )}
      <div className="col-span-2">
        <Label htmlFor={n("condition")}>Condición</Label>
        <select id={n("condition")} name={n("condition")} value={type} onChange={(e) => setType(e.target.value as Condition["type"])} className={selectClass}>
          <option value="nuevo">Nuevo</option>
          <option value="reacondicionado">Reacondicionado</option>
        </select>
      </div>
      {type === "reacondicionado" && (
        <>
          <div>
            <Label htmlFor={n("grade")}>Grado</Label>
            <select id={n("grade")} name={n("grade")} defaultValue={refurb?.grade ?? "A"} className={selectClass}>
              <option value="A">A · como nuevo</option>
              <option value="B">B · detalles leves</option>
              <option value="C">C · marcas visibles</option>
            </select>
          </div>
          <div>
            <Label htmlFor={n("batteryHealth")}>Batería %</Label>
            <input id={n("batteryHealth")} name={n("batteryHealth")} required inputMode="numeric" defaultValue={refurb?.batteryHealth} placeholder="89" className={inputClass} />
          </div>
          <div>
            <Label htmlFor={n("imei")} optional>
              IMEI
            </Label>
            <input id={n("imei")} name={n("imei")} inputMode="numeric" maxLength={32} defaultValue={variant?.imei} className={inputClass} />
          </div>
          <div>
            <Label htmlFor={n("serial")} optional>
              Serial
            </Label>
            <input id={n("serial")} name={n("serial")} maxLength={64} defaultValue={variant?.serial} className={inputClass} />
          </div>
        </>
      )}
      {mode === "create" && (
        <div className="col-span-2">
          <Label htmlFor={n("lowStockThreshold")} optional>
            Avisar cuando queden
          </Label>
          <input id={n("lowStockThreshold")} name={n("lowStockThreshold")} inputMode="numeric" placeholder="2" className={inputClass} />
        </div>
      )}
      {uploads && (
        <div className="col-span-2">
          <PhotoField
            name={n("images")}
            label="Fotos de esta variante"
            optional
            defaultUrls={variant?.images.map((i) => i.url) ?? []}
            uploads={uploads}
            hint="Las de esta unidad (clave en reacondicionados) o de este color. Sin fotos, la tienda muestra las del producto."
          />
        </div>
      )}
      {mode === "edit" && (
        <div className="col-span-2">
          <Check name={n("isActive")} label="A la venta" hint="Si la apagas, deja de verse en la tienda." defaultChecked={variant?.isActive ?? true} />
        </div>
      )}
    </div>
  );
}

/**
 * Lee los campos de VariantFields de un FormData en la forma del contrato. Un SKU vacío no se manda:
 * la API arma uno legible y único (0.13.0).
 */
export function readVariant(fd: FormData, prefix: string, mode: "create" | "edit") {
  const n = (k: string) => `${prefix}${k}`;
  const type = String(fd.get(n("condition")) ?? "nuevo");
  const condition =
    type === "reacondicionado"
      ? { type: "reacondicionado" as const, grade: String(fd.get(n("grade")) ?? "A"), batteryHealth: intField(fd, n("batteryHealth")) }
      : { type: "nuevo" as const };
  const compare = intField(fd, n("compareAtPriceCop"));
  const imei = type === "reacondicionado" ? textField(fd, n("imei")) : undefined;
  const serial = type === "reacondicionado" ? textField(fd, n("serial")) : undefined;
  // Fotos propias (WEB-06): solo si el formulario las tiene. Al editar, una lista vacía las quita.
  const images = fd.has(n("images")) ? readPhotos(fd, n("images"), textField(fd, n("label"))) : undefined;
  return {
    label: textField(fd, n("label")),
    sku: textField(fd, n("sku")),
    priceCop: intField(fd, n("priceCop")),
    // Al editar, vacío = quitar la oferta / el dato.
    compareAtPriceCop: mode === "edit" ? (compare ?? null) : compare,
    imei: mode === "edit" ? (imei ?? null) : imei,
    serial: mode === "edit" ? (serial ?? null) : serial,
    condition,
    lowStockThreshold: intField(fd, n("lowStockThreshold")),
    ...(images && (mode === "edit" || images.length > 0) ? { images } : {}),
    ...(mode === "create" ? { stock: intField(fd, n("stock")) ?? 0 } : { isActive: fd.get(n("isActive")) === "on" }),
  };
}
