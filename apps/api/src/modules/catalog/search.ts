import { normalize } from "../../lib/text.ts";

/**
 * Sinónimos de cómo busca la gente (docs/PALABRAS-CLAVE.md) → palabra que sí aparece en el catálogo.
 * Misma lista que el mock del front (apps/web/src/lib/api/mock.ts) para que la búsqueda real
 * dé los mismos resultados que vio el cliente en desarrollo.
 */
export const SYNONYMS: Readonly<Record<string, string>> = {
  estuche: "forro",
  estuches: "forro",
  funda: "forro",
  fundas: "forro",
  carcasa: "forro",
  carcasas: "forro",
  forros: "forro",
  case: "forro",
  mica: "vidrio",
  micas: "vidrio",
  protector: "vidrio",
  vidrios: "vidrio",
  mando: "control",
  joystick: "control",
  controles: "control",
  play: "ps",
  playstation: "ps",
  cargadores: "cargador",
  celulares: "celular",
  usado: "reacondicionado",
  usados: "reacondicionado",
  segunda: "reacondicionado",
  audifonos: "audio",
};

const STOPWORDS = new Set(["de", "para", "el", "la", "los", "las", "un", "una", "con", "y"]);

/** "Fundas para el iPhone 13" → ["forro", "iphone", "13"]. Todas deben aparecer en el producto. */
export function searchWords(q: string | undefined): string[] {
  if (!q) return [];
  return normalize(q)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOPWORDS.has(w))
    .map((w) => SYNONYMS[w] ?? w);
}

export type SearchableProduct = {
  name: string;
  brand: string;
  category: string;
  description: string;
  tags: string[];
  variants: { label: string; conditionType: "nuevo" | "reacondicionado" }[];
  /** Nombres y aliases del modelo (si es celular) y de los modelos compatibles. */
  models: { name: string; aliases: string[] }[];
  /** (0.10.0) Conector del accesorio: "cable lightning" lo encuentra aunque el nombre no lo diga. */
  connector?: "lightning" | "usb_c" | "micro_usb" | null;
};

/** Cómo escribe la gente cada conector. */
const CONNECTOR_WORDS = { lightning: "lightning", usb_c: "usb-c tipo c", micro_usb: "micro usb v8" } as const;

/**
 * Texto donde se busca: nombre, marca, categoría, descripción, tags, variantes, condición
 * y modelos compatibles. Se guarda normalizado en Product.searchText.
 */
export function buildSearchText(p: SearchableProduct): string {
  const conditions = [...new Set(p.variants.map((v) => v.conditionType))].map((c) =>
    c === "reacondicionado" ? "reacondicionado usado" : "nuevo",
  );
  return normalize(
    [
      p.name,
      p.brand,
      p.category,
      p.description,
      ...p.tags,
      ...p.variants.map((v) => v.label),
      ...p.models.flatMap((m) => [m.name, ...m.aliases]),
      ...conditions,
      ...(p.connector ? [CONNECTOR_WORDS[p.connector]] : []),
    ]
      .join(" ")
      // "ps5" también debe encontrar "ps 5" y viceversa. Con \d+ (el mock del front usa \d
      // y convierte "a15" en "a1 a 15", así "a15" no se encuentra).
      .replace(/([a-z])(\d+)/gi, "$1$2 $1 $2"),
  )
    .replace(/\s+/g, " ")
    .trim();
}
