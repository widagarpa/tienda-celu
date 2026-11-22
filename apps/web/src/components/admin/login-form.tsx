"use client";

import { useRouter } from "next/navigation";
import { loginAction } from "@/actions/admin";
import { TextField } from "@/components/form/fields";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

export function LoginForm({ expired }: { expired?: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useAdminAction();

  return (
    <form
      method="post"
      className="space-y-4 rounded-2xl border bg-card p-5"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        run(() => loginAction({ email: fd.get("email"), password: fd.get("password") }), {
          refresh: false,
          onOk: () => router.replace("/admin"),
        });
      }}
    >
      {expired && !error && <FormMessage error="Tu sesión se cerró. Vuelve a entrar." />}
      <TextField name="email" label="Correo" type="email" autoComplete="username" inputMode="email" required />
      <TextField name="password" label="Clave" type="password" autoComplete="current-password" required />
      <FormMessage error={error} />
      <SubmitButton pending={pending} className="w-full">
        Entrar
      </SubmitButton>
    </form>
  );
}
