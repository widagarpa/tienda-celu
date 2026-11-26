import { subcategoryLabel, type Category } from "@tienda-celu/contracts";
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
  // estuche / case = forro: la cubierta del celular, del control o de los audífonos (negocio, 2026-11-24)
  case: "forro",
  cases: "forro",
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
  // (0.14.0) categorías nuevas: "tablet" ya encuentra "tablets", "reloj" a "relojes", "dron" a "drones"
  tableta: "tablet",
  tabletas: "tablet",
  laptop: "portatil",
  laptops: "portatil",
  manilla: "banda",
  manillas: "banda",
  patineta: "scooter",
  patinetas: "scooter",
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
  category: Category;
  /** (0.14.0) Clave de la subcategoría: entra su nombre visible ("power-banks" → "Power banks"). */
  subcategory?: string | null;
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
 * Texto donde se busca: nombre, marca, categoría, subcategoría, descripción, tags, variantes,
 * condición y modelos compatibles. Se guarda normalizado en Product.searchText.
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
      ...(p.subcategory ? [subcategoryLabel(p.category, p.subcategory)] : []),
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

/**
 * Palabras que, justo después del nombre de un modelo, hablan de OTRO modelo: "iphone 13 pro" no es
 * el iPhone 13 (un forro del 13 no le sirve al 13 Pro), "galaxy s24 ultra" no es el S24.
 */
export const MODEL_SUFFIXES: ReadonlySet<string> = new Set(["pro", "max", "plus", "ultra", "mini", "lite", "fe", "5g", "se", "neo", "prime", "power", "edge", "fold", "flip"]);

/**
 * ¿La búsqueda nombra un modelo de celular? Busca el nombre o un alias del modelo como palabras
 * seguidas (de los modelos que coinciden, gana el más largo: "redmi note 13" antes que "note 13").
 *   ["cargador", "samsung", "a05s"] → Galaxy A05s + ["cargador"]
 *   ["forro", "iphone", "13", "pro"] → null (es otro modelo)
 */
export function findPhoneModel<M extends { name: string; aliases: readonly string[] }>(
  words: readonly string[],
  models: readonly M[],
): { model: M; rest: string[] } | null {
  let best: { model: M; start: number; length: number } | null = null;
  for (const model of models) {
    for (const label of [model.name, ...model.aliases]) {
      const tokens = searchWords(label);
      if (tokens.length === 0 || tokens.length > words.length || (best && tokens.length <= best.length)) continue;
      for (let start = 0; start + tokens.length <= words.length; start++) {
        const next = words[start + tokens.length];
        if (tokens.every((t, i) => words[start + i] === t) && !(next && MODEL_SUFFIXES.has(next))) {
          best = { model, start, length: tokens.length };
          break;
        }
      }
    }
  }
  if (!best) return null;
  return { model: best.model, rest: [...words.slice(0, best.start), ...words.slice(best.start + best.length)] };
}
