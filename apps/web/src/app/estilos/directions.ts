/**
 * Tres direcciones visuales para elegir el design system (WEB-02).
 * Cada una define tokens de color, radio y tipografía. Al elegir una, sus tokens
 * pasan a globals.css y esta carpeta se borra.
 */
export type Direction = {
  id: "vitrina" | "neon" | "barrio";
  name: string;
  tagline: string;
  why: string;
  fontVar: string;
  radius: number;
  dark: boolean;
  colors: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    muted: string;
    primary: string;
    onPrimary: string;
    accent: string;
    sale: string;
    heroFrom: string;
    heroTo: string;
    onHero: string;
  };
};

export const directions: Direction[] = [
  {
    id: "vitrina",
    name: "A · Vitrina",
    tagline: "Clara, limpia y confiable",
    why: "Transmite confianza para vender reacondicionados: mucho blanco, azul eléctrico y fotos protagonistas. Se siente como tienda oficial.",
    fontVar: "var(--font-jakarta)",
    radius: 16,
    dark: false,
    colors: {
      bg: "#F4F6F9",
      surface: "#FFFFFF",
      surfaceAlt: "#EEF2F7",
      border: "#E3E8EF",
      text: "#0F172A",
      muted: "#5B6B80",
      primary: "#2459E8",
      onPrimary: "#FFFFFF",
      accent: "#0E9F6E",
      sale: "#E11D48",
      heroFrom: "#1E40AF",
      heroTo: "#2459E8",
      onHero: "#FFFFFF",
    },
  },
  {
    id: "neon",
    name: "B · Neón",
    tagline: "Oscura, tech y gamer",
    why: "Ideal si los controles de Play y accesorios gamer pesan mucho. Fondo oscuro, verde lima neón y aire de tecnología.",
    fontVar: "var(--font-grotesk)",
    radius: 12,
    dark: true,
    colors: {
      bg: "#0A0E13",
      surface: "#121922",
      surfaceAlt: "#1A2430",
      border: "#223040",
      text: "#E8EEF4",
      muted: "#8D9BAA",
      primary: "#B8FF3C",
      onPrimary: "#0A0E13",
      accent: "#2FD6F0",
      sale: "#FF4D6D",
      heroFrom: "#14202B",
      heroTo: "#1B3B2A",
      onHero: "#E8EEF4",
    },
  },
  {
    id: "barrio",
    name: "C · Barrio",
    tagline: "Cálida, cercana y alegre",
    why: "Se siente como la tienda de confianza del barrio: tonos cálidos, naranja y verde petróleo, letras redondeadas. Invita a escribir por WhatsApp.",
    fontVar: "var(--font-nunito)",
    radius: 22,
    dark: false,
    colors: {
      bg: "#FFF7EF",
      surface: "#FFFFFF",
      surfaceAlt: "#FCEBDD",
      border: "#F1DDCB",
      text: "#2A1B12",
      muted: "#86685A",
      primary: "#E4570F",
      onPrimary: "#FFFFFF",
      accent: "#0F766E",
      sale: "#C2185B",
      heroFrom: "#E4570F",
      heroTo: "#F08A2E",
      onHero: "#FFFFFF",
    },
  },
];
