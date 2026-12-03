import { MessageCircle, ShieldCheck, Truck } from "lucide-react";

const items = [
  { icon: ShieldCheck, title: "Garantía", text: "En celulares y accesorios" },
  { icon: Truck, title: "Domicilios", text: "En Pereira y alrededores" },
  { icon: MessageCircle, title: "Asesoría", text: "Por WhatsApp" },
];

export function TrustStrip() {
  return (
    <section aria-label="Por qué comprarnos" className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map(({ icon: Icon, title, text }) => (
        <div key={title} className="flex flex-col items-center gap-1 rounded-xl bg-muted px-1 py-3 text-center sm:flex-row sm:gap-3 sm:px-4 sm:text-left">
          <Icon className="size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="text-[12px] font-bold sm:text-sm">{title}</p>
            <p className="text-[10.5px] leading-tight text-muted-foreground sm:text-xs">{text}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
