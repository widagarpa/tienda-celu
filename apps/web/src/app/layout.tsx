import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { GOOGLE_SITE_VERIFICATION, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    // Nombre del negocio y lo que vende en todas las páginas (Google muestra unos 60 caracteres).
    default: "Tienda Celu Pereira | Celulares nuevos y usados, estuches y accesorios",
    template: "%s | Tienda Celu · Celulares y accesorios en Pereira",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // Vista previa al compartir el link (WhatsApp, Instagram, Facebook). La imagen sale de opengraph-image.
  openGraph: { type: "website", locale: "es_CO", siteName: SITE_NAME, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image" },
  verification: GOOGLE_SITE_VERIFICATION ? { google: GOOGLE_SITE_VERIFICATION } : undefined,
  appleWebApp: { capable: true, title: "Tienda Celu", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#03202c" },
  ],
};

/**
 * Fotos de producto con el link roto: las marca con data-failed y ProductThumb muestra el ícono de
 * la categoría. Es una línea en el HTML que escucha los errores de todas las imágenes, en vez de
 * JavaScript de React por cada foto. Va antes del contenido para no perderse ningún error.
 */
const brokenPhotoScript =
  'document.addEventListener("error",function(e){var t=e.target;if(t&&t.hasAttribute&&t.hasAttribute("data-photo"))t.setAttribute("data-failed","")},true)';

/**
 * Raíz: solo fuente, colores y metadatos. La tienda (app/(tienda)/layout.tsx) y el panel
 * (app/admin) tienen cada uno su propio marco (barras, menús).
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CO" className={`${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <script dangerouslySetInnerHTML={{ __html: brokenPhotoScript }} />
        {children}
      </body>
    </html>
  );
}
