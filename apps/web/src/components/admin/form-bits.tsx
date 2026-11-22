"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

/** Mensajes y botón de guardar para los formularios del panel. */

export function FormMessage({ error, done }: { error?: string | null; done?: string | null }) {
  if (error)
    return (
      <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] font-semibold text-destructive">
        {error}
      </p>
    );
  if (done)
    return (
      <p role="status" className="flex items-center gap-1.5 rounded-lg bg-success/12 px-3 py-2 text-[13px] font-semibold text-success">
        <CheckCircle2 className="size-4" aria-hidden /> {done}
      </p>
    );
  return null;
}

export function SubmitButton({
  pending,
  children,
  variant = "primary",
  className,
  ...props
}: { pending?: boolean; children: ReactNode; variant?: "primary" | "secondary" | "danger" } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const hydrated = useHydrated();
  return (
    <button
      type="submit"
      disabled={!hydrated || pending || props.disabled}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-lg px-5 text-[15px] font-bold transition-colors disabled:opacity-60",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "secondary" && "bg-secondary text-secondary-foreground hover:bg-accent",
        variant === "danger" && "bg-destructive/10 text-destructive hover:bg-destructive/20",
        className,
      )}
      {...props}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Check({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg py-1.5">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 shrink-0 accent-primary" />
      <span>
        <span className="block text-[14px] font-semibold">{label}</span>
        {hint && <span className="block text-[12px] text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** Lee un número entero de un FormData ("1.650.000" → 1650000). Vacío → undefined. */
export function intField(fd: FormData, name: string): number | undefined {
  const raw = String(fd.get(name) ?? "").replace(/[^\d-]/g, "");
  if (raw === "" || raw === "-") return undefined;
  return Number.parseInt(raw, 10);
}

export function textField(fd: FormData, name: string): string | undefined {
  const v = String(fd.get(name) ?? "").trim();
  return v === "" ? undefined : v;
}
