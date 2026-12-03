import type { FulfillmentMethod, PaymentMethod, ShippingZoneId } from "@tienda-celu/contracts";

/**
 * Borrador del checkout, guardado en ESTE navegador mientras el cliente escribe.
 *
 * Si abre las políticas, se pasa a WhatsApp o el celular recarga la página (pasa mucho en el
 * navegador de Instagram y Facebook, y en celulares con poca memoria), al volver encuentra lo que
 * ya había escrito. Va en sessionStorage: se borra solo al cerrar la pestaña, y aquí al crear el
 * pedido. No guarda la aceptación de términos: esa se marca cada vez.
 */
export const draftFields = ["name", "whatsapp", "email", "neighborhood", "address", "notes"] as const;
export type DraftField = (typeof draftFields)[number];

export type CheckoutDraft = {
  /** Lo escrito en el formulario, tal cual (también los campos vacíos). */
  fields?: Partial<Record<DraftField, string>>;
  paymentMethod?: PaymentMethod;
  remember?: boolean;
  fulfillment?: FulfillmentMethod;
  tradeInCode?: string;
  /** (0.16.0) Cupón aplicado. */
  couponCode?: string;
  /** (0.18.0) Zona de domicilio elegida. */
  zone?: ShippingZoneId;
};

const KEY = "tc:checkout-borrador";

/** {} si no hay borrador, en el servidor o sin almacenamiento. */
export function readCheckoutDraft(): CheckoutDraft {
  try {
    const raw = sessionStorage.getItem(KEY);
    const draft: unknown = raw ? JSON.parse(raw) : null;
    return draft && typeof draft === "object" ? (draft as CheckoutDraft) : {};
  } catch {
    return {};
  }
}

/** Mezcla `patch` con lo guardado. Un valor undefined quita ese dato. */
export function updateCheckoutDraft(patch: CheckoutDraft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...readCheckoutDraft(), ...patch }));
  } catch {
    /* sin almacenamiento: el checkout funciona igual, solo sin borrador */
  }
}

export function clearCheckoutDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento */
  }
}
