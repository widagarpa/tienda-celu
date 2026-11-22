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

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: devAllowedOrigins,
  cacheComponents: true,
  // WEB-14: el comprobante de pago viaja en una Server Action (máx. 5 MB + campos).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  partialPrefetching: true,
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
