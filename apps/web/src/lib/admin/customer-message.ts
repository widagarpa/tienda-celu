import type { AdminOrder } from "@tienda-celu/contracts";
import { formatCop } from "@/lib/format";
import { GOOGLE_REVIEW_URL, SITE_NAME, absoluteUrl } from "@/lib/site";

/** Notas que pone la API cuando se cambia el estado sin escribir nada (apps/api, DEFAULT_NOTE). */
const AUTO_NOTES = new Set(["Tu pedido va en camino.", "Tu pedido está listo para recoger en la tienda.", "Pedido cancelado."]);

/**
 * Mensaje prellenado para escribirle al cliente desde el panel, según el estado del pedido y con
 * su link de rastreo. Quien atiende lo puede cambiar en WhatsApp antes de enviarlo.
 */
export function customerWhatsappMessage(order: AdminOrder): string {
  const name = order.customer.name.trim().split(/\s+/)[0];
  const pickup = order.fulfillmentMethod === "recoger_en_tienda";
  const link = absoluteUrl(`/pedido/${order.code}`);
  const total = formatCop(order.totalCop);
  const hi = `¡Hola ${name}! Te escribimos de ${SITE_NAME} por tu pedido ${order.code}`;
  // La nota que se escribió al pasar al estado actual (ej. "Guía Servientrega 123456" o el motivo).
  // Si no se escribió nada, la API pone una nota automática que ya dice lo mismo que el mensaje.
  const last = [...order.statusHistory].reverse().find((h) => h.status === order.status)?.note?.trim();
  const rawNote = last && !AUTO_NOTES.has(last) ? last : undefined;
  const note = rawNote ? ` ${rawNote.replace(/[.\s]+$/, "")}.` : "";

  switch (order.status) {
    case "pendiente":
      if (order.paymentMethod === "transferencia") {
        return `${hi} por ${total}. Para ${pickup ? "tenerlo listo" : "despacharlo"} nos falta el comprobante de la transferencia: lo puedes subir aquí ${link} o mandarlo por este chat.`;
      }
      if (order.paymentMethod === "contraentrega") {
        return `${hi} por ${total}. ¿Nos confirmas que todo está bien para ${pickup ? "tenerlo listo en la tienda" : "despacharlo"}? Pagas en efectivo ${pickup ? "al recogerlo" : "al recibirlo"}.`;
      }
      return `${hi} por ${total}. Todavía no vemos el pago confirmado. Si ya pagaste, mándanos el comprobante por aquí.`;
    case "pago_en_revision":
      return `${hi}. Recibimos tu comprobante y estamos revisando el pago; te avisamos apenas lo confirmemos. Estado: ${link}`;
    case "pagado":
      return `${hi}. ¡Tu pago está confirmado! Ya estamos preparando tu pedido. Estado: ${link}`;
    case "enviado":
      return pickup
        ? `${hi}. ¡Ya está listo para recoger en la tienda!${note} Muestra el código ${order.code} cuando vengas. Estado: ${link}`
        : `${hi}. ¡Tu pedido va en camino!${note} Puedes ver el estado aquí: ${link}`;
    case "entregado":
      return `${hi}. ¡Gracias por tu compra! Si algo no está bien con tu pedido, escríbenos por aquí y te ayudamos.${
        GOOGLE_REVIEW_URL ? ` Y si te gustó, ¿nos regalas una reseña en Google? Nos ayuda mucho: ${GOOGLE_REVIEW_URL}` : ""
      }`;
    case "cancelado":
      return `${hi}. Tu pedido quedó cancelado.${rawNote ? ` Motivo: ${rawNote.replace(/[.\s]+$/, "")}.` : ""} Si quieres retomarlo o tienes alguna pregunta, escríbenos por aquí.`;
  }
}
