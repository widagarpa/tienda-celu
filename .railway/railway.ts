/**
 * Tienda Celu en Railway (Infrastructure as Code). Un solo archivo para todo el proyecto:
 * base de datos, API y tienda web. Ver docs/DEPLOY-RAILWAY.md.
 *
 *   railway config plan    → muestra qué va a cambiar (no toca nada)
 *   railway config apply   → aplica después de confirmar
 *
 * Reglas:
 * - Aquí NO van claves ni datos privados: se ponen en el panel de Railway.
 * - preserve() solo sirve para variables que YA existen en Railway ("deja el valor que está").
 *   Por eso los secretos se agregan aquí como preserve() DESPUÉS de crearlos en el panel
 *   (ver SECRETOS abajo); si no, el siguiente `apply` los borraría.
 * - Lo que se quite de este archivo, `apply` lo borra en Railway (servicios y variables).
 *   Revisa siempre el plan antes de aplicar.
 * - Región: Virginia, la más cercana a Colombia. Railway la llama "iad".
 *
 * SECRETOS Y DATOS DE LA TIENDA (panel de Railway; luego aquí como preserve()):
 *   Ya creados (abajo como preserve()):
 *     api: CLIENT_IP_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, STORE_HOURS, STORE_WHATSAPP_NUMBER,
 *          STORE_ADDRESS, CLOUDINARY_URL, WOMPI_PUBLIC_KEY, WOMPI_PRIVATE_KEY, WOMPI_EVENTS_SECRET,
 *          WOMPI_INTEGRITY_SECRET
 *     web: NEXT_PUBLIC_WHATSAPP_NUMBER, NEXT_PUBLIC_INSTAGRAM_URL, GOOGLE_SITE_VERIFICATION,
 *          NEXT_PUBLIC_STORE_LEGAL_NAME, NEXT_PUBLIC_STORE_EMAIL
 *          (CLIENT_IP_SECRET de la web es una referencia: ${{api.CLIENT_IP_SECRET}})
 *   Pendientes (agregarlos aquí solo después de crearlos en el panel):
 *     api: STORE_TRANSFER_ACCOUNTS, ANTHROPIC_API_KEY
 *     web: NEXT_PUBLIC_FACEBOOK_URL, NEXT_PUBLIC_TIKTOK_URL
 */
import { defineRailway, group, postgres, preserve, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  /** Virginia ("iad" en Railway; el nombre viejo us-east4-eqdc4a hace fallar el apply). */
  const region = { iad: 1 };

  /** Comunes a los dos servicios de Node. */
  const node = {
    NODE_ENV: "production",
    // engines dice ">=24": se fija 24 (LTS) para que Railway no tome una versión más nueva.
    RAILPACK_NODE_VERSION: "24",
    NPM_CONFIG_UPDATE_NOTIFIER: "false",
  };

  // -------------------------------------------------------------------------
  // Base de datos (Postgres administrado por Railway, con backups)
  // -------------------------------------------------------------------------
  const db = postgres("postgres");

  /**
   * Comprobantes de pago (WEB-14): el disco del contenedor se borra en cada despliegue, así que van
   * en un volumen persistente. Con volumen la API corre en 1 réplica (no admite varias).
   * 500 MB en Virginia ("iad"): es lo que permite la prueba de Railway (pedir 1 GB hacía fallar
   * el apply) y lo que Railway creó. Al pasar a Hobby se puede subir (hasta 5 GB): aumentar es
   * seguro; bajar el tamaño o cambiar la región es destructivo.
   */
  const uploads = volume("comprobantes", { region: "iad", sizeMB: 500 });

  // -------------------------------------------------------------------------
  // API (apps/api: Fastify + Prisma). Pública: la usa la web y recibe los avisos de Wompi.
  // Node 24 ejecuta TypeScript directo: no hay paso de compilación, solo verificación de tipos.
  // -------------------------------------------------------------------------
  const api = service("api", {
    // Cuando el código esté en GitHub (con tu aprobación), descomenta para desplegar solo al hacer push:
    // source: github("widagarpa/tienda-celu", { branch: "main" }),
    build: "npm run typecheck -w packages/contracts && npm run typecheck -w apps/api",
    start: "npm run start -w apps/api",
    // Migraciones de Prisma antes de cada despliegue; si fallan, el despliegue no sale.
    preDeploy: "npm run db:migrate -w apps/api",
    healthcheck: "/health/db",
    healthcheckTimeout: 120,
    replicas: region,
    volumeMounts: { "/data": uploads },
    env: {
      ...node,
      PORT: "8080",
      API_PORT: "8080",
      // "::" escucha en IPv4 e IPv6 (la red privada de Railway es IPv6).
      API_HOST: "::",
      DATABASE_URL: db.env.DATABASE_URL,
      UPLOADS_DIR: "/data/uploads",
      API_CORS_ORIGIN: "https://${{web.RAILWAY_PUBLIC_DOMAIN}}",
      // Wompi devuelve al cliente a <PUBLIC_WEB_URL>/pedido/<código> (API-11).
      PUBLIC_WEB_URL: "https://${{web.RAILWAY_PUBLIC_DOMAIN}}",
      WOMPI_ORDER_TTL_MINUTES: "60",

      // Tienda (públicos, se pueden cambiar aquí o en el panel)
      STORE_NAME: "Tienda Celu",
      STORE_CITY: "Pereira",
      STORE_DEPARTMENT: "Risaralda",
      TRADE_IN_ENABLED: "true",
      SHIPPING_FLAT_COP: "12000",
      FREE_SHIPPING_FROM_COP: "200000",
      ADMIN_SESSION_HOURS: "12",
      // Secretos ya creados en el panel (preserve = deja el valor que está en Railway).
      // Los demás de la lista SECRETOS se agregan aquí cuando existan.
      CLIENT_IP_SECRET: preserve(),
      // Fotos de producto (API-08), aplicada el 2026-11-24. Sin ella, el panel solo acepta links.
      CLOUDINARY_URL: preserve(),
      ADMIN_EMAIL: preserve(),
      ADMIN_PASSWORD: preserve(),
      STORE_HOURS: preserve(),
      // WhatsApp de la tienda (provisional): se cambia solo en el panel.
      STORE_WHATSAPP_NUMBER: preserve(),
      // Dirección de la tienda: con ella se activa "Recoger en tienda" (vacía = solo domicilio).
      STORE_ADDRESS: preserve(),
      // Pagos con Wompi (API-11), llaves de Producción puestas en el panel el 2026-12-02.
      WOMPI_PUBLIC_KEY: preserve(),
      WOMPI_PRIVATE_KEY: preserve(),
      WOMPI_INTEGRITY_SECRET: preserve(),
      WOMPI_EVENTS_SECRET: preserve(),
    },
  });

  // -------------------------------------------------------------------------
  // Tienda web (apps/web: Next.js). Las variables NEXT_PUBLIC_* se fijan al compilar:
  // si cambias una, hay que volver a desplegar la web.
  // El build lee el catálogo de la API (páginas de producto y sitemap): la API debe estar arriba.
  // -------------------------------------------------------------------------
  const web = service("web", {
    // source: github("widagarpa/tienda-celu", { branch: "main" }),
    build: "npm run build -w apps/web",
    start: "npm run start -w apps/web",
    healthcheck: "/",
    healthcheckTimeout: 120,
    replicas: region,
    env: {
      ...node,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_API_URL: "https://${{api.RAILWAY_PUBLIC_DOMAIN}}",
      // La web llama a la API por la red privada de Railway (sin salir a internet). Al compilar no
      // existe esa red, y la web usa NEXT_PUBLIC_API_URL (ver apps/web/src/lib/api-url.ts).
      API_INTERNAL_URL: "http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}",
      // Cuando haya dominio propio (BIZ-01), cambia a "https://tudominio.co".
      NEXT_PUBLIC_SITE_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
      // Mismo secreto que la API: firma la IP real del cliente (límite de peticiones por persona).
      CLIENT_IP_SECRET: "${{api.CLIENT_IP_SECRET}}",
      // Datos públicos de la tienda puestos en el panel (preserve = deja el valor que está en Railway).
      // El WhatsApp es provisional: se cambia solo en el panel y luego se vuelve a desplegar la web.
      NEXT_PUBLIC_WHATSAPP_NUMBER: preserve(),
      NEXT_PUBLIC_INSTAGRAM_URL: preserve(),
      GOOGLE_SITE_VERIFICATION: preserve(),
      // Responsable de las ventas y de los datos (políticas). Es un dato personal: solo en el panel.
      NEXT_PUBLIC_STORE_LEGAL_NAME: preserve(),
      // Correo para peticiones, quejas y datos personales (políticas).
      NEXT_PUBLIC_STORE_EMAIL: preserve(),
      // Los que faltan (Facebook, TikTok): ver arriba.
    },
    // Con dominio propio: domains: ["tiendacelu.co", "www.tiendacelu.co"],
  });

  return project("tienda-celu", {
    resources: [group("Backend", [db, uploads, api]), web],
  });
});
