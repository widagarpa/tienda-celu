import "server-only";

/**
 * Dirección de la API para el servidor de la web (el navegador nunca llama a la API directo).
 *
 * - En Railway, API_INTERNAL_URL apunta a la red privada (http://api.railway.internal:8080): no
 *   sale a internet, no paga tráfico de salida y se ahorra el TLS y el proxy público.
 * - Mientras corre `next build` la red privada no existe (Railway compila aparte), así que las
 *   páginas estáticas leen el catálogo por el dominio público (NEXT_PUBLIC_API_URL).
 * - Sin API_INTERNAL_URL todo va por NEXT_PUBLIC_API_URL, como antes: borrarla en Railway es la
 *   forma de volver atrás si algo falla.
 */
const building = process.env.NEXT_PHASE === "phase-production-build";

export const API_URL = (!building && process.env.API_INTERNAL_URL) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * Tiempo máximo de espera a la API, en milisegundos. Si la API se cuelga, la página muestra su error
 * (reintentar o WhatsApp) en vez de quedarse cargando: sin límite, Node espera hasta 5 minutos.
 * Crear un pedido o subir un comprobante tiene más margen.
 */
export const API_TIMEOUT_MS = { read: 10_000, write: 20_000, upload: 30_000 } as const;
