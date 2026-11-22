import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { SiteHeader } from "@/components/shell/site-header";
import { SiteFooter } from "@/components/shell/site-footer";
import { BottomNav, BottomNavView } from "@/components/shell/bottom-nav";
import { WhatsAppFab } from "@/components/shell/whatsapp-fab";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Tienda Celu — Celulares, forros y accesorios",
    template: "%s · Tienda Celu",
  },
  description:
    "Celulares nuevos y reacondicionados con garantía, forros, vidrio templado, cargadores y controles para Play. Compra en línea o por WhatsApp.",
  applicationName: "Tienda Celu",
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CO" className={`${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main className="flex flex-1 flex-col">{children}</main>
        <SiteFooter />
        <Suspense fallback={<BottomNavView />}>
          <WhatsAppFab />
          <BottomNav />
        </Suspense>
      </body>
    </html>
  );
}
