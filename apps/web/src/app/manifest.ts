import type { MetadataRoute } from "next";

// PWA: permite "Agregar a la pantalla de inicio". Colores e íconos definitivos en WEB-02.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tienda Cel",
    short_name: "Tienda Cel",
    description: "Celulares, forros, vidrio templado y accesorios. Compra en línea o por WhatsApp.",
    lang: "es-CO",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["shopping"],
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
