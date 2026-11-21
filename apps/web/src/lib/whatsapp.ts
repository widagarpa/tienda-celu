/**
 * Links wa.me de la tienda. El número sale de NEXT_PUBLIC_WHATSAPP_NUMBER
 * (formato internacional sin "+", ej. 573001234567). Sin número, wa.me deja
 * elegir el contacto, así el botón funciona igual en desarrollo.
 * Los mensajes prellenados de pedido/producto los define el Chat IA (WA-01).
 */
export const STORE_WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "") ?? "";

export function whatsappLink(text: string): string {
  const base = STORE_WHATSAPP ? `https://wa.me/${STORE_WHATSAPP}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}
