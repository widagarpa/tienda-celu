import type { NextConfig } from "next";

/**
 * Solo desarrollo: Next bloquea sus scripts a otros equipos de la red, así que en el celular
 * (http://192.168.1.118:3000) la página carga pero los botones no funcionan. Aquí van las IPs o
 * nombres permitidos, separados por comas (DEV_ALLOWED_ORIGINS en apps/web/.env.local si cambia la
 * IP del computador). No aplica en producción.
 */
const devAllowedOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "192.168.1.118")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/** Encabezados de seguridad de todas las páginas (la API ya tiene los suyos). */
const securityHeaders = [
  // El navegador no adivina el tipo de un archivo (evita que algo se ejecute como script).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Al salir a otro sitio solo se comparte el dominio, nunca la ruta (p. ej. /pedido/TC-…).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Nadie puede meter la tienda dentro de otra página para engañar clics (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  // La tienda no usa cámara (el comprobante se elige con el selector de archivos), micrófono ni ubicación.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  // Siempre por HTTPS durante un año. En local (http) el navegador lo ignora.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  allowedDevOrigins: devAllowedOrigins,
  cacheComponents: true,
  // WEB-14: el comprobante de pago viaja en una Server Action (máx. 5 MB + campos).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  /**
   * Fotos de producto con next/image (WebP del ancho justo para cada pantalla). Hoy se pegan como
   * link en el panel, de cualquier sitio https, por eso se acepta cualquier dominio https. Next 16
   * ya bloquea direcciones internas, SVG y archivos de más de 50 MB. Cuando las fotos se suban desde
   * el panel (API-08), conviene dejar aquí solo el dominio de ese almacenamiento.
   */
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
    // Solo los anchos que usa la tienda (menos versiones de cada foto que generar y guardar).
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // Una foto ya optimizada se reutiliza 7 días.
    minimumCacheTTL: 60 * 60 * 24 * 7,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
