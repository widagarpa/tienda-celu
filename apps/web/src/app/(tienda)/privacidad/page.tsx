import type { Metadata } from "next";
import { A, Bullets, Callout, PolicyPage, Section } from "@/components/legal/policy";
import { StoreContact } from "@/components/legal/store-contact";
import { getStoreInfo } from "@/lib/api";
import { SIC_URL, STORE_LEGAL_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Tratamiento de datos",
  description: "Política de tratamiento de datos personales de Tienda Celu (Ley 1581 de 2012): qué datos pedimos, para qué y cómo ejercer tus derechos.",
  alternates: { canonical: "/privacidad" },
};

export default async function PrivacyPage() {
  const store = await getStoreInfo();
  return (
    <PolicyPage
      title="Tratamiento de datos"
      intro="Cuidamos tus datos y solo los usamos para atender tu compra o tu retoma. Esta es nuestra política según la Ley 1581 de 2012 y el Decreto 1377 de 2013."
    >
      <Section title="Quién es el responsable">
        <StoreContact store={store} topic="mis datos personales" />
      </Section>

      <Section title="Qué datos pedimos">
        <Bullets
          items={[
            <>
              <strong>Para tu pedido:</strong> nombre, número de WhatsApp, correo (opcional) y dirección de entrega.
            </>,
            <>
              <strong>Para una retoma:</strong> los mismos datos de contacto, el modelo y estado de tu celular y, si nos lo das, el IMEI.
            </>,
            <>
              <strong>Para confirmar un pago por transferencia:</strong> el comprobante que nos envíes.
            </>,
            "No guardamos datos de tarjetas: si pagas con tarjeta o PSE, los maneja directamente la pasarela de pagos.",
          ]}
        />
      </Section>

      <Section title="Para qué los usamos">
        <Bullets
          items={[
            "Procesar, despachar y entregar tu pedido, y avisarte por WhatsApp en qué va.",
            "Valorar tu celular en una retoma y aplicar el valor a tu compra.",
            "Atender garantías, cambios, devoluciones, peticiones y quejas.",
            "Cumplir obligaciones legales y contables (por ejemplo, facturación).",
            "Enviarte promociones solo si nos das tu autorización aparte. Puedes pedir que no te escribamos más en cualquier momento.",
          ]}
        />
      </Section>

      <Section title="Con quién los compartimos">
        <Bullets
          items={[
            "La transportadora o el domiciliario: nombre, teléfono y dirección, solo para la entrega.",
            "La pasarela de pagos, cuando pagas con ella.",
            "Proveedores de tecnología que nos ayudan a funcionar (servidores, mensajería), que deben guardar confidencialidad.",
            "Autoridades, solo cuando la ley lo exija.",
          ]}
        />
        <p>Nunca vendemos ni alquilamos tus datos.</p>
      </Section>

      <Section title="Tus derechos">
        <p>Como titular de tus datos puedes:</p>
        <Bullets
          items={[
            "Conocer, actualizar y corregir tus datos.",
            "Pedir prueba de la autorización que nos diste.",
            "Saber cómo hemos usado tus datos.",
            "Revocar la autorización o pedir que borremos tus datos, cuando no tengamos un deber legal de conservarlos.",
            <>
              Presentar quejas ante la <A href={SIC_URL}>Superintendencia de Industria y Comercio (SIC)</A>.
            </>,
          ]}
        />
        <p>
          Escríbenos por los canales de contacto de arriba. Respondemos las consultas en máximo <strong>10 días hábiles</strong> y los reclamos
          en máximo <strong>15 días hábiles</strong>.
        </p>
      </Section>

      <Section title="Lo que guarda tu navegador">
        <p>
          Tu carrito, el celular que elegiste y, si marcas “recordar mis datos”, tu nombre y dirección, se guardan solo en tu propio celular o
          computador para que no tengas que escribirlos otra vez. No usamos cookies de publicidad. Usamos Google Analytics para contar visitas de forma agregada (qué páginas se ven y
          desde dónde llegan), sin tu nombre ni tu WhatsApp. Puedes borrar todo esto limpiando los datos del navegador.
        </p>
      </Section>

      <Section title="Seguridad y tiempo que los guardamos">
        <p>
          Protegemos tus datos con medidas técnicas y de acceso (solo el equipo de la tienda entra al panel, con clave). Los guardamos mientras
          sean necesarios para las finalidades de arriba y por el tiempo que exija la ley.
        </p>
        <Callout>
          Al comprar o pedir una retoma marcas la casilla de autorización: así autorizas a {STORE_LEGAL_NAME} a tratar tus datos según esta
          política.
        </Callout>
      </Section>
    </PolicyPage>
  );
}
