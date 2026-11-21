import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** Pantalla provisional para secciones que aún no se construyen. */
export function ComingSoon({
  icon: Icon,
  title,
  text,
  feature,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  /** ID del roadmap, ej. "WEB-07". */
  feature: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <Icon className="size-8" aria-hidden />
      </span>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
      <p className="text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">En construcción · {feature}</p>
      <Link href="/" className={buttonVariants({ className: "mt-2 h-11 rounded-full px-6" })}>
        Volver al inicio
      </Link>
    </div>
  );
}
