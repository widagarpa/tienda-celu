/**
 * Regla de envío PROVISIONAL (solo mocks). La real la define el back por zonas (API-13)
 * y el negocio decide montos. Valores de ejemplo:
 */
export const SHIPPING_FLAT_COP = 12_000;
export const FREE_SHIPPING_FROM_COP = 200_000;

export function shippingFor(subtotalCop: number): number {
  return subtotalCop >= FREE_SHIPPING_FROM_COP ? 0 : SHIPPING_FLAT_COP;
}
