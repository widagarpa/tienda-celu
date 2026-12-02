import type { MetadataRoute } from "next";

// PWA: permite "Agregar a la pantalla de inicio". Colores de la marca (globals.css).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tienda Celu Pereira",
    short_name: "Tienda Celu",
    description: "Celulares, estuches, vidrio templado y accesorios. Compra en línea o por WhatsApp.",
    lang: "es-CO",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["shopping"],
    // Android pide PNG de 192 y 512 para instalar; "maskable" va sin esquinas (Android le pone su
    // propia forma). El de iPhone es src/app/apple-icon.png. Todos salen de public/brand/logo-icono.png
    // (átomo sobre cuadrado blanco); el maskable lleva más margen para la zona segura.
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
