/**
 * SKU automático cuando se deja vacío en el panel: producto + variante + condición + 3 caracteres al
 * azar para que no choque con otro. Ej.: "Samsung Galaxy A07" · "4 GB + 64 GB" → "SAMS-GALA-A07-4GB-64GB-K7Q".
 */
export function autoSku(productName: string, variantLabel: string, condition: { type: string; grade?: string }): string {
  const words = (s: string, plus: string, max: number) =>
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/(\d)\.(\d{3})/g, "$1$2") // 10.000 → 10000
      .replace(/\bUNICA\b/g, " ")
      .replace(/\+/g, plus)
      .replace(/[^A-Z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      // "128 GB" → "128GB", "10000 MAH" → "10000MAH"
      .reduce<string[]>((acc, w) => {
        const prev = acc.at(-1);
        return /^(GB|TB|MB|MAH|W|MM)$/.test(w) && prev && /^\d+$/.test(prev) ? [...acc.slice(0, -1), prev + w] : [...acc, w];
      }, [])
      // Las palabras con números van completas (modelo, capacidad); las demás, en 4 letras.
      .map((w) => (/\d/.test(w) ? w : w.slice(0, 4)))
      .slice(0, max);

  const cond = condition.type === "reacondicionado" ? [`R${condition.grade ?? ""}`] : [];
  const random = Math.random().toString(36).slice(2, 5).toUpperCase().padEnd(3, "X");
  // En el nombre, "+" es parte del modelo (Tab A11+); en la variante separa memorias (4 GB + 64 GB).
  return [...words(productName, " PLUS ", 5), ...words(variantLabel, " ", 4), ...cond, random].join("-").slice(0, 64);
}
