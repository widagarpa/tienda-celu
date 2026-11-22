import type { Metadata } from "next";
import { Package } from "lucide-react";
import { TrackForm } from "@/components/order/track-form";

export const metadata: Metadata = { title: "Rastrear mi pedido" };

export default function RastrearPage() {
  return (
    <div className="mx-auto w-full max-w-md px-4 pt-8 sm:pt-12">
      <span className="grid size-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <Package className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-2xl font-extrabold">Rastrear mi pedido</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Escribe el código y te mostramos en qué va tu pedido.</p>
      <TrackForm />
    </div>
  );
}
