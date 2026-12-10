import { Suspense } from "react";
import Script from "next/script";
import { GA_ID } from "@/lib/site";
import { SiteHeader } from "@/components/shell/site-header";
import { SiteFooter } from "@/components/shell/site-footer";
import { BottomNav, BottomNavView } from "@/components/shell/bottom-nav";
import { WhatsAppFab } from "@/components/shell/whatsapp-fab";
import { ChatWidget } from "@/components/chat/chat-widget";

/** Marco de la tienda: header, pie, botón de WhatsApp y barra inferior en celular. */
export default function TiendaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a
        href="#contenido"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <SiteHeader />
      <main id="contenido" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </main>
      <SiteFooter />
      {GA_ID && (
        <>
          {/* Google Analytics 4: cuenta visitas y, con la medición mejorada, los cambios de página. */}
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config","${GA_ID}")`}
          </Script>
        </>
      )}
      <Suspense fallback={<BottomNavView />}>
        <WhatsAppFab />
        <ChatWidget />
        <BottomNav />
      </Suspense>
    </>
  );
}
