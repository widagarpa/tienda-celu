"use client";

import { changePasswordAction } from "@/actions/admin";
import { TextField } from "@/components/form/fields";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

export function PasswordForm() {
  const { run, pending, error, done, setError } = useAdminAction();
  return (
    <form
      method="post"
      className="space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        const form = ev.currentTarget;
        const fd = new FormData(form);
        const newPassword = String(fd.get("newPassword") ?? "");
        if (newPassword !== String(fd.get("confirm") ?? "")) return setError("Las claves nuevas no coinciden.");
        run(() => changePasswordAction({ currentPassword: fd.get("currentPassword"), newPassword }), {
          success: "Clave cambiada.",
          refresh: false,
          onOk: () => form.reset(),
        });
      }}
    >
      <TextField name="currentPassword" label="Clave actual" type="password" autoComplete="current-password" required />
      <TextField name="newPassword" label="Clave nueva" type="password" autoComplete="new-password" minLength={10} required />
      <TextField name="confirm" label="Repite la clave nueva" type="password" autoComplete="new-password" minLength={10} required />
      <FormMessage error={error} done={done} />
      <SubmitButton pending={pending} className="w-full">
        Cambiar clave
      </SubmitButton>
    </form>
  );
}
