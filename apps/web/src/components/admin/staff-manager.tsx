"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { StaffAccount } from "@tienda-celu/contracts";
import type { z } from "zod";
import { createStaffAction, updateStaffAction } from "@/actions/admin";
import { Label, TextField, selectClass } from "@/components/form/fields";
import { formatDateTime } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { useAdminAction } from "./use-action";

type Account = z.output<typeof StaffAccount>;

const ROLE_HINT = {
  admin: "Todo: productos, precios, equipo.",
  staff: "Pedidos, stock y retomas. No cambia precios ni productos.",
};

export function StaffManager({ staff, meId }: { staff: Account[]; meId: string }) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      {staff.map((s) => {
        const locked = s.lockedUntil && new Date(s.lockedUntil) > new Date();
        return (
          <article key={s.id} className={cn("rounded-xl border bg-card", !s.isActive && "opacity-70")}>
            <button
              type="button"
              onClick={() => setOpen(open === s.id ? null : s.id)}
              aria-expanded={open === s.id}
              className="flex w-full items-center gap-3 p-3.5 text-left"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground">
                {s.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {s.name} {s.id === meId && <span className="text-[12px] font-normal text-muted-foreground">(tú)</span>}
                </span>
                <span className="block truncate text-[12.5px] text-muted-foreground">{s.email}</span>
                <span className="block text-[12px] text-muted-foreground">
                  {s.lastLoginAt ? `Entró ${formatDateTime(s.lastLoginAt)}` : "Nunca ha entrado"}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 text-[11.5px] font-bold">
                <span className="rounded-full bg-secondary px-2 py-0.5">{s.role === "admin" ? "Admin" : "Empleado"}</span>
                {!s.isActive && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">Sin acceso</span>}
                {locked && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">Bloqueado</span>}
              </span>
            </button>
            {open === s.id && (
              <div className="border-t p-3.5">
                <StaffEdit account={s} isMe={s.id === meId} locked={!!locked} />
              </div>
            )}
          </article>
        );
      })}

      {adding ? (
        <div className="rounded-xl border bg-card p-3.5">
          <p className="mb-2 text-[15px] font-bold">Nuevo empleado</p>
          <StaffCreateForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed text-sm font-semibold text-primary hover:bg-accent"
        >
          <Plus className="size-4" aria-hidden /> Agregar empleado
        </button>
      )}
    </div>
  );
}

function RoleSelect({ id, defaultValue, disabled }: { id: string; defaultValue: "admin" | "staff"; disabled?: boolean }) {
  const [role, setRole] = useState(defaultValue);
  return (
    <div>
      <Label htmlFor={id}>Rol</Label>
      <select id={id} name="role" value={role} disabled={disabled} onChange={(e) => setRole(e.target.value as "admin" | "staff")} className={selectClass}>
        <option value="staff">Empleado</option>
        <option value="admin">Administrador</option>
      </select>
      <p className="mt-1 text-[12px] text-muted-foreground">{ROLE_HINT[role]}</p>
    </div>
  );
}

function StaffCreateForm({ onDone }: { onDone: () => void }) {
  const { run, pending, error } = useAdminAction();
  return (
    <form
      method="post"
      className="space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        run(
          () =>
            createStaffAction({
              name: fd.get("name"),
              email: fd.get("email"),
              role: fd.get("role"),
              password: fd.get("password"),
            }),
          { onOk: onDone },
        );
      }}
    >
      <TextField name="name" label="Nombre" required minLength={2} maxLength={80} autoComplete="off" />
      <TextField name="email" label="Correo" type="email" required autoComplete="off" />
      <RoleSelect id="new-role" defaultValue="staff" />
      <TextField name="password" label="Clave inicial" type="password" required minLength={10} autoComplete="new-password" />
      <p className="text-[12px] text-muted-foreground">Dásela en persona; la persona la cambia en “Mi cuenta” al entrar.</p>
      <FormMessage error={error} />
      <div className="flex gap-2">
        <button type="button" onClick={onDone} className="h-12 flex-1 rounded-lg bg-secondary text-[15px] font-semibold hover:bg-accent">
          Cancelar
        </button>
        <SubmitButton pending={pending} className="flex-[2]">
          Crear
        </SubmitButton>
      </div>
    </form>
  );
}

function StaffEdit({ account, isMe, locked }: { account: Account; isMe: boolean; locked: boolean }) {
  const save = useAdminAction();
  const reset = useAdminAction();
  const access = useAdminAction();
  const unlock = useAdminAction();

  return (
    <div className="space-y-4">
      <form
        method="post"
        className="space-y-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.currentTarget);
          save.run(() => updateStaffAction(account.id, { name: fd.get("name"), role: isMe ? undefined : fd.get("role") }), { success: "Guardado." });
        }}
      >
        <TextField name="name" label="Nombre" defaultValue={account.name} required minLength={2} maxLength={80} />
        <RoleSelect id={`role-${account.id}`} defaultValue={account.role} disabled={isMe} />
        {isMe && <p className="text-[12px] text-muted-foreground">No puedes cambiar tu propio rol.</p>}
        <FormMessage error={save.error} done={save.done} />
        <SubmitButton pending={save.pending} variant="secondary" className="h-11 w-full">
          Guardar
        </SubmitButton>
      </form>

      <form
        method="post"
        className="space-y-3 border-t pt-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const form = ev.currentTarget;
          const password = String(new FormData(form).get("password") ?? "");
          reset.run(() => updateStaffAction(account.id, { password }), {
            success: "Clave restablecida. Se cerraron sus sesiones.",
            onOk: () => form.reset(),
          });
        }}
      >
        <TextField name="password" label="Nueva clave" type="password" minLength={10} required autoComplete="new-password" />
        <FormMessage error={reset.error} done={reset.done} />
        <SubmitButton pending={reset.pending} variant="secondary" className="h-11 w-full">
          Restablecer clave
        </SubmitButton>
      </form>

      {!isMe && (
        <div className="space-y-2 border-t pt-3">
          {locked && (
            <>
              <button
                type="button"
                disabled={unlock.pending}
                onClick={() => unlock.run(() => updateStaffAction(account.id, { unlock: true }), { success: "Desbloqueado." })}
                className="h-11 w-full rounded-lg bg-secondary text-sm font-semibold hover:bg-accent"
              >
                Quitar bloqueo por intentos fallidos
              </button>
              <FormMessage error={unlock.error} done={unlock.done} />
            </>
          )}
          <button
            type="button"
            disabled={access.pending}
            onClick={() => {
              if (account.isActive && !confirm(`¿Quitarle el acceso a ${account.name}? Se cierran sus sesiones.`)) return;
              access.run(() => updateStaffAction(account.id, { isActive: !account.isActive }));
            }}
            className={cn(
              "h-11 w-full rounded-lg text-sm font-semibold",
              account.isActive ? "bg-destructive/10 text-destructive hover:bg-destructive/20" : "bg-primary text-primary-foreground",
            )}
          >
            {account.isActive ? "Quitar acceso" : "Devolver acceso"}
          </button>
          <FormMessage error={access.error} />
        </div>
      )}
    </div>
  );
}
