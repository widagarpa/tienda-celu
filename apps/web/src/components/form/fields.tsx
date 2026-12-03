import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Piezas de formulario con el estilo Vitrina (checkout, retoma…). */

export const inputClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3.5 text-[15px] outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-3 focus:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/20";

export const selectClass = cn(
  inputClass,
  "appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9",
  "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235b6b80' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
);

export function Label({ htmlFor, children, optional }: { htmlFor: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold">
      {children}
      {optional && <span className="font-normal text-muted-foreground"> (opcional)</span>}
    </label>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-[12.5px] font-semibold text-destructive">
      {message}
    </p>
  );
}

export function TextField({
  name,
  id = name,
  label,
  optional,
  error,
  className,
  ...props
}: { name: string; label: string; optional?: boolean; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  // `id` aparte del nombre cuando hay varios formularios iguales en la página (ids únicos).
  return (
    <div>
      <Label htmlFor={id} optional={optional}>
        {label}
      </Label>
      <input
        id={id}
        name={name}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(inputClass, className)}
        {...props}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

/** Grupo de botones de opción única (sí/no, estados). Accesible como radiogroup. */
export function Segmented<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="text-[13.5px] font-semibold">{label}</p>
      {hint && <p className="text-[12px] text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={cn(
                "min-h-10 rounded-full px-4 text-[13px] font-semibold transition-colors",
                on ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
