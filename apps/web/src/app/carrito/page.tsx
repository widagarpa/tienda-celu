import type { Metadata } from "next";
import { ShoppingBag } from "lucide-react";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Carrito" };

export default function CarritoPage() {
  return (
    <ComingSoon
      icon={ShoppingBag}
      title="Tu carrito"
      text="Aquí verás lo que agregaste y podrás pagar en línea o enviar el pedido por WhatsApp."
      feature="WEB-08 / WEB-09"
    />
  );
}
