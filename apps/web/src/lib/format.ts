const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

/** 1650000 → "$ 1.650.000" */
export function formatCop(value: number): string {
  return cop.format(value).replace(/ /g, " ");
}

/** Porcentaje de descuento entre precio anterior y actual. */
export function discountPercent(price: number, compareAt?: number): number | null {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
