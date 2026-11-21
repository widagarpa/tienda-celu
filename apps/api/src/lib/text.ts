/** Minúsculas y sin tildes: "Vidrio Templado Pequeño" → "vidrio templado pequeno". */
export const normalize = (s: string): string => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** "Forro Silicona iPhone 13!" → "forro-silicona-iphone-13". */
export function slugify(s: string): string {
  return normalize(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}
