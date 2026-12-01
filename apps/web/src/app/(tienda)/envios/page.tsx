import type { Metadata } from "next";
import { A, Bullets, Callout, PolicyPage, Section } from "@/components/legal/policy";
import { StoreContact, hasRealAddress } from "@/components/legal/store-contact";
import { getStoreInfo } from "@/lib/api";
import { formatCop } from "@/lib/format";
import { DELIVERY_TIME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Envíos y entregas",
  description: "Domicilios en Pereira, envíos a toda Colombia y recoger en tienda: tiempos, costos y qué hacer al recibir tu pedido.",
  alternates: { canonical: "/envios" },
};

export default async function ShippingPage() {
  const store = await getStoreInfo();
  const { flatCop, freeFromCop } = store.shipping;
  return (
    <PolicyPage title="Envíos y entregas" intro={`Estamos en ${store.city} (${store.department}) y enviamos a toda Colombia.`}>
      <Section title="Costo del envío">
        <Bullets
          items={[
            <>
              Envío: <strong>{formatCop(flatCop)}</strong> por pedido.
            </>,
            <>
              <strong>Gratis</strong> en compras desde {formatCop(freeFromCop)}.
            </>,
            "El valor exacto lo ves en el carrito antes de pagar.",
          ]}
        />
      </Section>

      <Section title="¿Cuánto se demora?">
        <Bullets
          items={[
            <>
              <strong>En {store.city}:</strong> domicilio {DELIVERY_TIME.local}.
            </>,
            <>
              <strong>Resto del país:</strong> por transportadora, {DELIVERY_TIME.national} según la ciudad.
            </>,
            "Despachamos cuando el pago está confirmado. Con contraentrega, despachamos cuando confirmamos tu pedido por WhatsApp.",
            "Te enviamos el número de guía por WhatsApp y lo ves también en el rastreo de tu pedido.",
          ]}
        />
      </Section>

      {store.pickupEnabled && (
        <Section title="Recoger en la tienda">
          <p>
            Al pagar puedes elegir <strong>recoger en tienda</strong>, sin costo de envío.
            {hasRealAddress(store) ? ` Estamos en ${store.address}, ${store.city}.` : ""} Te avisamos por WhatsApp cuando esté listo.
          </p>
          {store.hours && <p>Horario: {store.hours}.</p>}
          <p className="text-[14px] text-muted-foreground">Lleva tu código de pedido (TC-…) y tu documento.</p>
        </Section>
      )}

      <Section title="Al recibir tu pedido">
        <Bullets
          items={[
            "Revisa que el paquete esté cerrado y sin golpes antes de firmar.",
            "Si ves algo raro, déjalo anotado con el mensajero, toma fotos y escríbenos ese mismo día.",
            "Prueba el producto apenas lo recibas. Si algo falla, avísanos de una vez.",
          ]}
        />
        <Callout>
          Puedes ver en qué va tu pedido en <A href="/pedido">Rastrear mi pedido</A> con tu código TC-….
        </Callout>
      </Section>

      <Section title="Contacto">
        <StoreContact store={store} topic="un envío" />
      </Section>
    </PolicyPage>
  );
}
