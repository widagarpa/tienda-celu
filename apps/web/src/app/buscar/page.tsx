import type { Metadata } from "next";
import { Search } from "lucide-react";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Buscar" };

export default function BuscarPage() {
  return (
    <ComingSoon
      icon={Search}
      title="Buscar"
      text="Aquí vas a poder buscar por modelo, marca o producto: iPhone 13, forro, vidrio templado, control play 5…"
      feature="WEB-04 / WEB-07"
    />
  );
}
