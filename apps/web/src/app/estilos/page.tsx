import type { Metadata } from "next";
import { Nunito, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { conditionLabel, phoneModels, products, toSummary } from "@/lib/catalog";
import { directions } from "./directions";
import { StyleLab, type DemoProduct } from "./style-lab";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk" });
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito" });

export const metadata: Metadata = {
  title: "Propuestas de diseño",
  robots: { index: false },
};

export default function EstilosPage() {
  const demoProducts: DemoProduct[] = products.map((p) => ({
    ...toSummary(p),
    conditionText: conditionLabel(p),
    phoneModelId: p.phoneModelId ?? null,
    compatibleModelIds: p.compatibleModelIds,
  }));

  return (
    <div className={`${jakarta.variable} ${grotesk.variable} ${nunito.variable} flex-1 bg-neutral-100 dark:bg-neutral-950`}>
      <StyleLab
        directions={directions}
        products={demoProducts}
        phoneModels={phoneModels.map((m) => ({ id: m.id, name: m.name, brand: m.brand }))}
      />
    </div>
  );
}
