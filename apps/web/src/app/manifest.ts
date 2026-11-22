import type { MetadataRoute } from "next";

// PWA: permite "Agregar a la pantalla de inicio". Colores del design system Vitrina.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tienda Celu",
    short_name: "Tienda Celu",
    description: "Celulares, forros, vidrio templado y accesorios. Compra en línea o por WhatsApp.",
    lang: "es-CO",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f6f9",
    theme_color: "#ffffff",
    categories: ["shopping"],
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
