/**
 * Datos del sitio para SEO y redes (WEB-16). Todo sale de variables de entorno para que el
 * negocio los cambie sin tocar código:
 *
 *   NEXT_PUBLIC_SITE_URL       dominio público, ej. https://tiendacelu.co (sin "/" al final)
 *   NEXT_PUBLIC_INSTAGRAM_URL  ej. https://instagram.com/tiendacelu
 *   NEXT_PUBLIC_FACEBOOK_URL   opcional
 *   NEXT_PUBLIC_TIKTOK_URL     opcional
 *   GOOGLE_SITE_VERIFICATION   código de Google Search Console (método "etiqueta HTML")
 */
export const SITE_NAME = "Tienda Celu";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const SITE_DESCRIPTION =
  "Celulares nuevos y reacondicionados con garantía, forros, vidrio templado, cargadores y controles para Play en Pereira, con envíos a toda Colombia. Compra en línea o por WhatsApp.";

export const GOOGLE_SITE_VERIFICATION = process.env.GOOGLE_SITE_VERIFICATION || undefined;

/**
 * Garantía de la tienda, en meses (decisión del negocio del 2026-11-25, docs/catalogo/DECISIONES.md):
 * lo nuevo, 12 meses (celulares, accesorios, audio, consolas); lo usado (reacondicionado) y el CPO, 6.
 * La usan la portada y /garantia para no contradecirse; el tiempo de cada producto sale en su ficha
 * (`warrantyMonths`). Si cambia, se cambia aquí.
 */
export const WARRANTY_MONTHS = { nuevo: 12, reacondicionado: 6 } as const;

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

export const socialProfiles = Object.values(SOCIAL).filter((v): v is string => !!v);

export function absoluteUrl(path: string) {
  return new URL(path, `${SITE_URL}/`).toString();
}

/** JSON para <script type="application/ld+json"> sin permitir cerrar la etiqueta. */
export function jsonLd(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
