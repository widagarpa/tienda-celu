import type { StoreInfo } from "@tienda-celu/contracts";
import { STORE_EMAIL, STORE_LEGAL_NAME } from "@/lib/site";
import { STORE_WHATSAPP, whatsappLink } from "@/lib/whatsapp";

/** La dirección configurada es real (no la de ejemplo del .env). */
export function hasRealAddress(store: StoreInfo) {
  return store.address.trim() !== "" && !/ejemplo/i.test(store.address);
}

export function storePlace(store: StoreInfo) {
  return hasRealAddress(store) ? `${store.address}, ${store.city} (${store.department})` : `${store.city} (${store.department})`;
}

/** WhatsApp legible: 573001234567 → +57 300 123 4567. */
export function prettyWhatsapp() {
  const n = STORE_WHATSAPP;
  if (n.length === 12 && n.startsWith("57")) return `+57 ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}`;
  return n ? `+${n}` : null;
}

/** Bloque "cómo contactarnos" de las políticas. */
export function StoreContact({ store, topic }: { store: StoreInfo; topic: string }) {
  const phone = prettyWhatsapp();
  return (
    <ul className="space-y-1.5">
      <li>
        <strong>Responsable:</strong> {STORE_LEGAL_NAME}, {storePlace(store)}.
      </li>
      <li>
        <strong>WhatsApp:</strong>{" "}
        <a href={whatsappLink(`¡Hola! Te escribo por ${topic}.`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary">
          {phone ?? "escríbenos aquí"}
        </a>
      </li>
      {STORE_EMAIL && (
        <li>
          <strong>Correo:</strong>{" "}
          <a href={`mailto:${STORE_EMAIL}`} className="font-semibold text-primary">
            {STORE_EMAIL}
          </a>
        </li>
      )}
      {store.hours && (
        <li>
          <strong>Horario:</strong> {store.hours}
        </li>
      )}
    </ul>
  );
}
