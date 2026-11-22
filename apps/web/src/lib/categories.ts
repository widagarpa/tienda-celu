import {
  BatteryCharging,
  Gamepad2,
  Headphones,
  Layers,
  Plug,
  Smartphone,
  SmartphoneNfc,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "@tienda-celu/contracts";

/** Etiquetas visibles con el lenguaje que usa la gente (ver docs/PALABRAS-CLAVE.md). */
export const categoryMeta: Record<Category, { label: string; icon: LucideIcon }> = {
  celulares: { label: "Celulares", icon: Smartphone },
  forros: { label: "Forros", icon: SmartphoneNfc },
  vidrios: { label: "Vidrio templado", icon: Layers },
  cargadores: { label: "Cargadores", icon: BatteryCharging },
  audio: { label: "Audio", icon: Headphones },
  gaming: { label: "Gaming", icon: Gamepad2 },
  accesorios: { label: "Accesorios", icon: Plug },
};

/** Orden en la home: lo que más se busca primero. */
export const categoryOrder: Category[] = ["celulares", "forros", "vidrios", "cargadores", "gaming", "audio", "accesorios"];

export const qualityLabel = { original: "Original", aaa: "AAA", generico: "Genérico" } as const;
