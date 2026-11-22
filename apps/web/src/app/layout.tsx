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
    default: "Tienda Celu — Celulares, forros y accesorios en Pereira",
    template: "%s · Tienda Celu",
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
    { media: "(prefers-color-scheme: light)", color: "#f4f6f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
};

/**
 * Raíz: solo fuente, colores y metadatos. La tienda (app/(tienda)/layout.tsx) y el panel
 * (app/admin) tienen cada uno su propio marco (barras, menús).
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CO" className={`${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
