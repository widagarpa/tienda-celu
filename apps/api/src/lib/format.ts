const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

/** 1650000 → "$ 1.650.000" (igual que el front). */
export function formatCop(value: number): string {
  return cop.format(value).replace(/\s/g, " ");
}
