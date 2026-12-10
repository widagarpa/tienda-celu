/**
 * Datos del sitio para SEO y redes (WEB-16). Todo sale de variables de entorno para que el
 * negocio los cambie sin tocar código:
 *
 *   NEXT_PUBLIC_SITE_URL       dominio público, ej. https://tiendacelu.co (sin "/" al final)
 *   NEXT_PUBLIC_INSTAGRAM_URL  ej. https://instagram.com/tiendacelu
 *   NEXT_PUBLIC_FACEBOOK_URL   opcional
 *   NEXT_PUBLIC_TIKTOK_URL     opcional
 *   GOOGLE_SITE_VERIFICATION   código de Google Search Console (método "etiqueta HTML")
 *   NEXT_PUBLIC_GA_ID          ID de Google Analytics 4, ej. G-ABC123XYZ
 *   NEXT_PUBLIC_GOOGLE_REVIEW_URL  link "Pedir reseñas" del Perfil de Empresa de Google
 */
export const SITE_NAME = "Tienda Celu";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const SITE_DESCRIPTION =
  "Celulares nuevos y usados con garantía, estuches, vidrio templado, cargadores y controles para Play en Pereira, con domicilio en Pereira, Dosquebradas y alrededores. Compra en línea o por WhatsApp.";

export const GOOGLE_SITE_VERIFICATION = process.env.GOOGLE_SITE_VERIFICATION || undefined;

/**
 * Garantía de la tienda, en meses (decisión del negocio del 2026-11-25, docs/catalogo/DECISIONES.md):
 * lo nuevo, 12 meses (celulares, accesorios, audio, consolas); lo usado y el CPO, 6.
 * La usan la portada y /garantia para no contradecirse; el tiempo de cada producto sale en su ficha
 * (`warrantyMonths`). Si cambia, se cambia aquí.
 */
export const WARRANTY_MONTHS = { nuevo: 12, reacondicionado: 6 } as const;

/**
 * Tiempos de entrega. La Ley 2439 de 2024 (art. 4, literal h) pide informarlos antes de terminar la
 * compra (si no, se entiende que son 30 días calendario): los usan /envios y el checkout para decir lo mismo.
 */
export const DELIVERY_TIME = { local: "el mismo día o el siguiente día hábil" } as const;

/**
 * Horas que un pedido sin pagar aparta los productos antes de cancelarse solo. Son los valores de la API
 * (ORDER_HOLD_TRANSFER_HOURS y ORDER_HOLD_COD_HOURS, API-14); /v1/store no los expone, así que si cambian
 * allá se cambian aquí. Los usan /terminos y el checkout.
 */
export const ORDER_HOLD_HOURS = { transferencia: 24, contraentrega: 48 } as const;

/** Autoridad de protección al consumidor: la Ley 1480 (art. 50, parágrafo) pide un enlace visible a su página. */
export const SIC_URL = "https://www.sic.gov.co";

/**
 * Responsable del tratamiento de datos y de las ventas (políticas, BIZ-03):
 *   NEXT_PUBLIC_STORE_LEGAL_NAME  nombre de la persona o empresa y su cédula/NIT, ej. "Ana Pérez · C.C. 123"
 *   NEXT_PUBLIC_STORE_EMAIL       correo para peticiones, quejas y datos personales
 */
export const STORE_LEGAL_NAME = process.env.NEXT_PUBLIC_STORE_LEGAL_NAME?.trim() || SITE_NAME;
export const STORE_EMAIL = process.env.NEXT_PUBLIC_STORE_EMAIL?.trim() || undefined;

const clean = (v: string | undefined) => (v && /^https:\/\//.test(v) ? v : undefined);

/** Perfiles de la tienda. Solo se muestran los que estén configurados. */
export const SOCIAL = {
  instagram: clean(process.env.NEXT_PUBLIC_INSTAGRAM_URL),
  facebook: clean(process.env.NEXT_PUBLIC_FACEBOOK_URL),
  tiktok: clean(process.env.NEXT_PUBLIC_TIKTOK_URL),
};

/** Google Analytics 4: solo se carga en la tienda (no en el panel) si el ID tiene la forma G-XXXX. */
export const GA_ID = /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID ?? "") ? process.env.NEXT_PUBLIC_GA_ID : undefined;

/** Link para dejar reseña en Google (se pide cuando el pedido ya se entregó). */
export const GOOGLE_REVIEW_URL = clean(process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL);

export const socialProfiles = Object.values(SOCIAL).filter((v): v is string => !!v);

export function absoluteUrl(path: string) {
  return new URL(path, `${SITE_URL}/`).toString();
}

/** JSON para <script type="application/ld+json"> sin permitir cerrar la etiqueta. */
export function jsonLd(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
