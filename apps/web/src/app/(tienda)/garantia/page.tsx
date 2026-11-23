import type { Metadata } from "next";
import { A, Bullets, Callout, PolicyPage, Section } from "@/components/legal/policy";
import { StoreContact } from "@/components/legal/store-contact";
import { getStoreInfo } from "@/lib/api";
import { REFURBISHED_WARRANTY_MONTHS as warranty } from "@/lib/site";

export const metadata: Metadata = {
  title: "Garantía",
  description: "Garantía de celulares nuevos y reacondicionados, forros, vidrios y accesorios en Tienda Celu: qué cubre y cómo hacerla válida.",
  alternates: { canonical: "/garantia" },
};

export default async function WarrantyPage() {
  const store = await getStoreInfo();
  return (
    <PolicyPage
      title="Garantía"
      intro="Todo lo que vendemos tiene garantía. El tiempo exacto de cada producto aparece en su ficha, junto al precio."
    >
      <Section title="¿Cuánto dura?">
        <Bullets
          items={[
            <>
              <strong>Celulares nuevos:</strong> el tiempo que indica la ficha del producto. Si no indica ninguno, aplica la garantía legal de un
              (1) año.
            </>,
            <>
              <strong>Celulares reacondicionados:</strong> el tiempo que indica la ficha (por lo general entre {warranty.min} y {warranty.max} meses), contado desde que
              lo recibes.
            </>,
            <>
              <strong>Forros, vidrios, cargadores y accesorios:</strong> el tiempo que indica la ficha. Los accesorios “originales” tienen la
              garantía de su marca.
            </>,
          ]}
        />
      </Section>

      <Section title="Qué cubre">
        <p>Fallas de funcionamiento que no vengan de un mal uso. Por ejemplo:</p>
        <Bullets
          items={[
            "El equipo no enciende, se reinicia solo o no carga.",
            "Fallas de señal, wifi, bluetooth, parlante, micrófono o botones.",
            "Cámaras, Face ID o huella que dejen de funcionar (si se vendieron funcionando).",
            "Un cargador o cable que deje de cargar con uso normal.",
          ]}
        />
      </Section>

      <Section title="Qué no cubre">
        <Bullets
          items={[
            "Golpes, caídas, pantalla o tapa rotas después de la entrega.",
            "Daños por agua u otros líquidos, aunque el equipo diga que resiste el agua.",
            "Equipos abiertos o reparados por otra persona, o con software modificado (root, jailbreak).",
            "El desgaste normal: rayones por uso y la batería que va perdiendo capacidad con el tiempo.",
            "Vidrios templados ya instalados que se rompan por un golpe (para eso están).",
          ]}
        />
        <p className="text-[14px] text-muted-foreground">
          En los reacondicionados la batería se entrega con la salud que dice la ficha (por ejemplo 89 %). La garantía cubre fallas de la batería,
          no la pérdida normal de capacidad por el uso.
        </p>
      </Section>

      <Section title="Cómo hacerla válida">
        <ol className="list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-primary">
          <li>Escríbenos por WhatsApp con tu código de pedido (TC-…) y cuéntanos qué pasa. Si puedes, manda una foto o un video corto.</li>
          <li>Te decimos cómo llevar o enviar el equipo. Si lo compraste fuera de Pereira, te indicamos la transportadora.</li>
          <li>Lo revisamos y te damos respuesta en máximo 15 días hábiles.</li>
          <li>
            Si la falla está cubierta, lo reparamos sin costo. Si no se puede reparar o la falla se repite, te lo cambiamos por uno igual o
            similar, o te devolvemos el dinero.
          </li>
        </ol>
        <Callout>
          Antes de entregarlo, haz una copia de tus fotos y datos, y cierra tu cuenta de iCloud o Google para que podamos revisarlo.
        </Callout>
      </Section>

      <Section title="Contacto">
        <StoreContact store={store} topic="una garantía" />
        <p className="text-[14px] text-muted-foreground">
          ¿Te arrepentiste de la compra y el producto está sin usar? Eso no es garantía sino retracto: mira{" "}
          <A href="/cambios-y-devoluciones">Cambios y devoluciones</A>.
        </p>
      </Section>
    </PolicyPage>
  );
}
