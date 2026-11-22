import Link from "next/link";
import { Smartphone } from "lucide-react";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-lg" aria-label="Tienda Celu, ir al inicio">
      <span className="grid size-8 place-items-center rounded-[10px] bg-primary text-primary-foreground">
        <Smartphone className="size-[18px]" strokeWidth={2.5} aria-hidden />
      </span>
      <span className="text-[17px] font-extrabold tracking-tight">
        tienda<span className="text-primary">celu</span>
      </span>
    </Link>
  );
}
