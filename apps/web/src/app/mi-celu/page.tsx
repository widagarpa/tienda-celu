import type { Metadata } from "next";
import { Smartphone } from "lucide-react";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Mi celu" };

export default function MiCeluPage() {
  return (
    <ComingSoon
      icon={Smartphone}
      title="Mi celu"
      text="Guarda tu modelo de celular y te mostramos forros, vidrios y cargadores que le sirven."
      feature="WEB-05"
    />
  );
}
