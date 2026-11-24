import type { Condition, Connector, OrderStatus, PaymentMethod, TradeInStatus } from "@tienda-celu/contracts";

/** Textos del panel (WEB-13), en el lenguaje de la tienda. */

/** (0.10.0) Conector de cables, cargadores con cable y audífonos de cable. */
export const connectorLabel: Record<Connector, string> = {
  lightning: "Lightning (iPhone 5 al 14)",
  usb_c: "USB-C (iPhone 15 en adelante y casi todo Android)",
  micro_usb: "Micro USB (Android económicos)",
};

export const orderStatusLabel: Record<OrderStatus, string> = {
  pendiente: "Pendiente de pago",
  pago_en_revision: "Pago en revisión",
  pagado: "Pagado",
  enviado: "Enviado",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

/** Con "recoger en tienda", el estado "enviado" significa "listo para recoger". */
export function orderStatusText(status: OrderStatus, pickup: boolean) {
  if (pickup && status === "enviado") return "Listo para recoger";
  return orderStatusLabel[status];
}

export const orderStatusOrder: OrderStatus[] = ["pendiente", "pago_en_revision", "pagado", "enviado", "entregado", "cancelado"];

/**
 * Contraentrega: el pedido sigue "pendiente" hasta que el cliente paga al recibir, pero ya hay que
 * despacharlo. Para el panel cuenta como "por despachar", no como "esperando pago".
 */
export function isToShip(o: { status: OrderStatus; paymentMethod: PaymentMethod }) {
  return o.status === "pagado" || (o.status === "pendiente" && o.paymentMethod === "contraentrega");
}

/** Texto y tono del distintivo de estado de un pedido. */
export function orderBadge(o: { status: OrderStatus; paymentMethod: PaymentMethod }, pickup = false): { label: string; tone: Tone } {
  if (o.status === "pendiente" && o.paymentMethod === "contraentrega") {
    return { label: pickup ? "Por alistar · paga al recoger" : "Por despachar · contraentrega", tone: "info" };
  }
  return { label: orderStatusText(o.status, pickup), tone: orderTone[o.status] };
}

export const tradeInStatusLabel: Record<TradeInStatus, string> = {
  recibida: "Recibida",
  en_revision: "En revisión",
  oferta_enviada: "Oferta enviada",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  completada: "Completada",
  cancelada: "Cancelada",
};

export const tradeInStatusOrder: TradeInStatus[] = [
  "recibida",
  "en_revision",
  "oferta_enviada",
  "aceptada",
  "completada",
  "rechazada",
  "cancelada",
];

/** Tono del distintivo de estado. */
export type Tone = "neutral" | "info" | "warn" | "ok" | "bad";

export const orderTone: Record<OrderStatus, Tone> = {
  pendiente: "warn",
  pago_en_revision: "warn",
  pagado: "info",
  enviado: "info",
  entregado: "ok",
  cancelado: "bad",
};

export const tradeInTone: Record<TradeInStatus, Tone> = {
  recibida: "warn",
  en_revision: "warn",
  oferta_enviada: "info",
  aceptada: "ok",
  rechazada: "bad",
  completada: "ok",
  cancelada: "bad",
};

export function conditionText(c: Condition) {
  return c.type === "nuevo" ? "Nuevo" : `Reacondicionado · Grado ${c.grade} · Batería ${c.batteryHealth} %`;
}

const dateTime = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});
const dateOnly = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));

/** WhatsApp de 10 dígitos → "300 123 4567". */
export function formatPhone(n: string) {
  return n.length === 10 ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : n;
}

/** Link para escribirle al cliente desde el panel. */
export function waToCustomer(whatsapp: string, text?: string) {
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/57${whatsapp}${q}`;
}
