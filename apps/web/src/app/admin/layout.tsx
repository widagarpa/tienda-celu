import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel Tienda Celu" },
  robots: { index: false, follow: false },
};

/** Panel de la tienda (WEB-13): sin el marco de la tienda (header, carrito, WhatsApp). */
export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return <div className="flex flex-1 flex-col bg-background">{children}</div>;
}
