import { fileURLToPath } from "node:url";
import { readCloudinaryUrl } from "./lib/cloudinary.ts";

/**
 * Configuración desde variables de entorno (ver .env.example en la raíz).
 * Los montos de envío son PROVISIONALES hasta que el negocio confirme (API-13 traerá zonas).
 */
const int = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`La variable ${name} debe ser un entero >= 0 (llegó "${raw}")`);
  return n;
};
/** Lista separada por comas. Vacía o ausente = valor por defecto (el .env.example las trae vacías). */
const list = (name: string, fallback: string): string[] =>
  (process.env[name]?.trim() || fallback)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig() {
  const env = process.env.NODE_ENV ?? "development";
  // Nunca tumba la API: si viene mal escrita, las fotos quedan apagadas y se avisa al arrancar.
  const cloudinaryEnv = readCloudinaryUrl(process.env.CLOUDINARY_URL, process.env.CLOUDINARY_FOLDER?.trim() || "tienda-celu/productos");
  return {
    env,
    isProduction: env === "production",
    isTest: env === "test",
    port: int("API_PORT", 4000),
    /**
     * "::" = doble pila (IPv4 + IPv6), igual que en Railway. Con "0.0.0.0" (solo IPv4), `localhost`
     * prueba primero ::1 y cada conexión tarda ~200 ms en Windows. API_HOST=0.0.0.0 si no hay IPv6.
     */
    host: process.env.API_HOST?.trim() || "::",
    corsOrigins: list("API_CORS_ORIGIN", "http://localhost:3000"),
    /** IPs/CIDR de proxies confiables (ej. el servidor de Next) para leer X-Forwarded-For. */
    trustProxy: list("API_TRUST_PROXY", "127.0.0.1,::1"),
    /**
     * Secreto compartido con la web para firmar la IP real del cliente (x-client-ip-*).
     * Vacío = la API usa la IP de la conexión (en producción detrás de la web, defínelo en ambas).
     */
    clientIpSecret: process.env.CLIENT_IP_SECRET?.trim() ?? "",
    rateLimit: {
      /** Peticiones por minuto por IP (global). */
      max: int("RATE_LIMIT_MAX", 300),
      checkoutMax: int("RATE_LIMIT_CHECKOUT_MAX", 10),
      loginMax: int("RATE_LIMIT_LOGIN_MAX", 10),
      /** Consultas de pedido o retoma por código (contra adivinar códigos). */
      trackMax: int("RATE_LIMIT_TRACK_MAX", 30),
      /** IPs sin límite (por defecto el propio equipo: el servidor de Next en desarrollo). */
      allowList: list("RATE_LIMIT_ALLOWLIST", env === "production" ? "" : "127.0.0.1,::1,::ffff:127.0.0.1"),
    },
    shipping: {
      flatCop: int("SHIPPING_FLAT_COP", 12_000),
      freeFromCop: int("FREE_SHIPPING_FROM_COP", 200_000),
    },
    store: {
      /** WhatsApp de la tienda, internacional sin "+": 573001234567. Puede ir vacío. */
      whatsappNumber: (process.env.STORE_WHATSAPP_NUMBER ?? "").replace(/\D/g, ""),
      /** Texto con las cuentas Nequi / Bre-B / Bancolombia (decisión del negocio). */
      transferAccounts: process.env.STORE_TRANSFER_ACCOUNTS?.trim() ?? "",
      name: process.env.STORE_NAME?.trim() || "Tienda Celu",
      /** Dirección física (BIZ). Sin dirección, "recoger en tienda" queda desactivado. */
      address: process.env.STORE_ADDRESS?.trim() ?? "",
      city: process.env.STORE_CITY?.trim() || "Por confirmar",
      department: process.env.STORE_DEPARTMENT?.trim() || "Por confirmar",
      hours: process.env.STORE_HOURS?.trim() || "Horario por confirmar",
      /** Retoma (recibir celulares como parte de pago). Se apaga con TRADE_IN_ENABLED=false. */
      tradeInEnabled: process.env.TRADE_IN_ENABLED?.trim() !== "false",
    },
    /**
     * (0.11.0) Fotos de producto en Cloudinary (API-08). Sin CLOUDINARY_URL no se suben fotos
     * (el panel sigue aceptando links). Carpeta dentro de la cuenta: CLOUDINARY_FOLDER.
     */
    cloudinary: cloudinaryEnv.config,
    /** Si CLOUDINARY_URL vino mal escrita: qué corregir (sin el secreto). Las fotos quedan apagadas. */
    cloudinaryProblem: cloudinaryEnv.problem,
    /** Carpeta PRIVADA para archivos subidos (comprobantes). Fuera del repo y nunca servida en público. */
    uploadsDir: process.env.UPLOADS_DIR?.trim() || fileURLToPath(new URL("../storage", import.meta.url)),
    /** URL pública del front (Wompi devuelve al cliente a <publicWebUrl>/pedido/<código>). */
    publicWebUrl: (process.env.PUBLIC_WEB_URL?.trim() || "http://localhost:3000").replace(/\/+$/, ""),
    /**
     * Wompi: se activa con llave pública + secreto de integridad + secreto de eventos.
     * pub_test_… = Sandbox (pruebas), pub_prod_… = Producción (dinero real).
     */
    wompi: (() => {
      const publicKey = process.env.WOMPI_PUBLIC_KEY?.trim() ?? "";
      const sandbox = !publicKey.startsWith("pub_prod_");
      return {
        publicKey,
        privateKey: process.env.WOMPI_PRIVATE_KEY?.trim() ?? "",
        integritySecret: process.env.WOMPI_INTEGRITY_SECRET?.trim() ?? "",
        eventsSecret: process.env.WOMPI_EVENTS_SECRET?.trim() ?? "",
        sandbox,
        apiBase: sandbox ? "https://sandbox.wompi.co/v1" : "https://production.wompi.co/v1",
        /** Minutos para pagar antes de que el pedido se cancele y se libere el stock. */
        orderTtlMinutes: int("WOMPI_ORDER_TTL_MINUTES", 60),
      };
    })(),
    /**
     * Horas que un pedido sin pagar aparta el stock antes de cancelarse solo (0 = no vence).
     * Transferencia: hasta que suba el comprobante. Contraentrega: hasta que la tienda lo despache.
     */
    orderHold: {
      transferenciaHours: int("ORDER_HOLD_TRANSFER_HOURS", 24),
      contraentregaHours: int("ORDER_HOLD_COD_HOURS", 48),
    },
    /** Topes contra pedidos falsos que apartan stock (0 = sin tope). */
    orderLimits: {
      /** Pedidos en estado `pendiente` por WhatsApp. */
      pendingPerWhatsapp: int("ORDER_MAX_PENDING_PER_WHATSAPP", 2),
      /** Pedidos por IP en 24 h (alto: en datos móviles muchas personas salen por la misma IP). */
      perIpPerDay: int("ORDER_MAX_PER_IP_DAY", 10),
    },
    admin: {
      sessionHours: int("ADMIN_SESSION_HOURS", 12),
      /** Fallos de login desde una misma IP (o de cambio de clave) que bloquean `lockMinutes`. */
      maxFailedLogins: 5,
      /** Fallos de login desde todas las IPs que bloquean la cuenta entera (contra bloquear al dueño). */
      maxFailedLoginsAllIps: 50,
      lockMinutes: 15,
    },
  };
}
