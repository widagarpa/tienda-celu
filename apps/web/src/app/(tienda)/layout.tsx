import { Suspense } from "react";
import { SiteHeader } from "@/components/shell/site-header";
import { SiteFooter } from "@/components/shell/site-footer";
import { BottomNav, BottomNavView } from "@/components/shell/bottom-nav";
import { WhatsAppFab } from "@/components/shell/whatsapp-fab";

/** Marco de la tienda: header, pie, botón de WhatsApp y barra inferior en celular. */
export default function TiendaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter />
      <Suspense fallback={<BottomNavView />}>
        <WhatsAppFab />
        <BottomNav />
      </Suspense>
    </>
  );
}
