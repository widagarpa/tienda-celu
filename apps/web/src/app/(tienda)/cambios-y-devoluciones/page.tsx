import type { Metadata } from "next";
import { A, Bullets, Callout, PolicyPage, Section } from "@/components/legal/policy";
import { StoreContact } from "@/components/legal/store-contact";
import { getStoreInfo } from "@/lib/api";

export const metadata: Metadata = {
  title: "Cambios y devoluciones",
  description: "Derecho de retracto de 5 días hábiles, cambios por modelo equivocado y reversión del pago en Tienda Celu.",
  alternates: { canonical: "/cambios-y-devoluciones" },
};

export default async function ReturnsPage() {
  const store = await getStoreInfo();
  return (
    <PolicyPage
      title="Cambios y devoluciones"
      intro="Si compraste en línea o por WhatsApp y te arrepentiste, o te equivocaste de modelo, aquí te contamos cómo devolverlo o cambiarlo."
    >
      <Section title="Derecho de retracto (te arrepentiste)">
        <p>
          Por comprar a distancia (en la página o por WhatsApp) tienes derecho a retractarte de la compra, según el Estatuto del Consumidor
          (Ley 1480 de 2011, artículo 47):
        </p>
        <Bullets
          items={[
            <>
              Tienes <strong>5 días hábiles</strong> contados desde que recibes el producto.
            </>,
            "El producto debe estar sin usar, en las mismas condiciones en que lo recibiste, con su caja, accesorios y regalos.",
            "El costo de enviarlo de vuelta lo asumes tú. Si estás en Pereira, puedes traerlo a la tienda.",
            <>
              Te devolvemos todo el dinero pagado en <strong>máximo 15 días calendario</strong>, al mismo medio de pago o por transferencia.
            </>,
          ]}
        />
        <p className="text-[14px] text-muted-foreground">
          Un vidrio templado ya instalado, un estuche con marcas de uso o un celular al que se le cambió la configuración de fábrica ya no están
          “sin usar”.
        </p>
      </Section>

      <Section title="Cambio por modelo equivocado">
        <p>
          ¿Pediste el estuche o el vidrio para otro modelo? Te lo cambiamos por el correcto dentro de los mismos 5 días hábiles, si está sin usar
          y en su empaque. Si el correcto cuesta más, pagas la diferencia; si cuesta menos, te devolvemos la diferencia.
        </p>
        <Callout>
          Para evitarlo, elige tu celular en <A href="/mi-celu">Accesorios para mi celular</A>: te mostramos solo lo que le sirve.
        </Callout>
      </Section>

      <Section title="Si el producto llegó dañado o falla">
        <p>
          Eso lo cubre la <A href="/garantia">garantía</A>, no el retracto. Escríbenos el mismo día que lo recibas con fotos del paquete y del
          producto.
        </p>
      </Section>

      <Section title="Reversión del pago">
        <p>
          Si pagaste con tarjeta, PSE u otro medio electrónico y fuiste víctima de fraude, no recibiste el producto o llegó otro distinto o
          defectuoso, puedes pedir que se reverse el pago (Ley 1480 de 2011, artículo 51). Debes avisarnos y avisar a tu banco dentro de los 5
          días hábiles siguientes a que te enteres.
        </p>
      </Section>

      <Section title="Cómo pedir un cambio o devolución">
        <ol className="list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-primary">
          <li>Escríbenos por WhatsApp con tu código de pedido (TC-…) y cuéntanos qué quieres hacer.</li>
          <li>Te decimos cómo traerlo o enviarlo.</li>
          <li>Cuando lo recibamos y revisemos, hacemos el cambio o te devolvemos el dinero.</li>
        </ol>
      </Section>

      <Section title="Contacto">
        <StoreContact store={store} topic="un cambio o devolución" />
      </Section>
    </PolicyPage>
  );
}
