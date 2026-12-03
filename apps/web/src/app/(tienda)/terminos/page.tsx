import type { Metadata } from "next";
import { A, Bullets, PolicyPage, Section } from "@/components/legal/policy";
import { StoreContact } from "@/components/legal/store-contact";
import { getStoreInfo } from "@/lib/api";
import { ORDER_HOLD_HOURS, SIC_URL, STORE_LEGAL_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Condiciones de compra de Tienda Celu: precios, pagos, celulares usados, retoma, garantía y envíos.",
  alternates: { canonical: "/terminos" },
};

export default async function TermsPage() {
  const store = await getStoreInfo();
  return (
    <PolicyPage
      title="Términos y condiciones"
      intro={`Estas son las condiciones para comprar en Tienda Celu, una tienda de ${store.city} (${store.department}) administrada por ${STORE_LEGAL_NAME}. Al hacer un pedido las aceptas.`}
    >
      <Section title="Precios y disponibilidad">
        <Bullets
          items={[
            "Los precios están en pesos colombianos (COP) y son los que ves al momento de pagar.",
            "Las unidades son limitadas, sobre todo en usados. Antes de pagar confirmamos que haya stock.",
            "Si por un error evidente un precio sale mal publicado, te avisamos y puedes seguir con el precio correcto o cancelar sin costo.",
          ]}
        />
      </Section>

      <Section title="Pedidos y pagos">
        <Bullets
          items={[
            "Al hacer el pedido recibes un código (TC-…) para seguirlo y te confirmamos por WhatsApp.",
            "Contraentrega: pagas al recibir, en efectivo, al domiciliario.",
            "Transferencia (Nequi o Bre-B): despachamos cuando confirmamos el pago. Envíanos el comprobante con tu código.",
            `Transferencia: si en ${ORDER_HOLD_HOURS.transferencia} horas no recibimos el comprobante, el pedido se cancela solo y los productos quedan libres.`,
            `Contraentrega: si en ${ORDER_HOLD_HOURS.contraentrega} horas no logramos confirmar tu pedido y despacharlo (o tenerlo listo para recoger), se cancela solo. Escríbenos por WhatsApp si aún lo quieres.`,
          ]}
        />
      </Section>

      <Section title="Celulares usados">
        <p>
          Un celular usado es un equipo que ya tuvo dueño; lo revisamos y probamos antes de venderlo. En la ficha de cada uno ves su grado y la
          salud de la batería:
        </p>
        <Bullets
          items={[
            <>
              <strong>Grado A:</strong> como nuevo, sin marcas visibles.
            </>,
            <>
              <strong>Grado B:</strong> detalles leves de uso que no afectan el funcionamiento.
            </>,
            <>
              <strong>Grado C:</strong> marcas visibles de uso; funciona bien y cuesta menos.
            </>,
            "Todos salen restablecidos de fábrica, sin cuentas de otra persona y con IMEI sin reporte.",
          ]}
        />
      </Section>

      <Section id="retoma" title="Retoma (tu celular como parte de pago)">
        <Bullets
          items={[
            "La retoma es solo en Pereira. En la web haces la revisión inicial y el valor que te da es un estimado; la retoma se termina en la tienda, donde revisamos el equipo y te damos la oferta final. Con retoma, el celular nuevo lo recibes en la tienda.",
            "Para recibirlo debes ser el dueño, presentar tu documento, y el celular debe tener el IMEI sin reporte de robo o pérdida.",
            "Debes cerrar tu cuenta de iCloud o de Google y restablecerlo de fábrica antes de entregarlo. Haz antes una copia de tus datos.",
            "La oferta final es válida por el tiempo que indica tu solicitud. Si la aceptas, el valor se descuenta de tu compra con el código RT-….",
            "Si el equipo que entregas no corresponde a lo que nos dijiste, la oferta puede cambiar o podemos no recibirlo.",
          ]}
        />
      </Section>

      <Section title="Garantía, envíos y devoluciones">
        <p>
          Lee <A href="/garantia">Garantía</A>, <A href="/envios">Envíos y entregas</A> y <A href="/cambios-y-devoluciones">Cambios y devoluciones</A>.
          Tus datos los tratamos según nuestra política de <A href="/privacidad">Tratamiento de datos</A>.
        </p>
      </Section>

      <Section title="Quejas y ley aplicable">
        <p>
          Estas condiciones se rigen por las leyes de Colombia, en especial el Estatuto del Consumidor (Ley 1480 de 2011). Si tienes una queja,
          escríbenos primero: queremos resolverla. También puedes acudir a la{" "}
          <A href={SIC_URL}>Superintendencia de Industria y Comercio (SIC)</A>.
        </p>
        <StoreContact store={store} topic="una queja o pregunta" />
      </Section>
    </PolicyPage>
  );
}
