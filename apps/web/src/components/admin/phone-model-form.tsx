"use client";

import { useRouter } from "next/navigation";
import type { Connector, OperatingSystem, PhoneModel } from "@tienda-celu/contracts";
import { createPhoneModelAction, updatePhoneModelAction } from "@/actions/admin";
import { Label, inputClass, selectClass } from "@/components/form/fields";
import { connectorLabel } from "@/lib/admin/labels";
import type { Result } from "@/lib/api/types";
import { FormMessage, SubmitButton, intField, textField } from "./form-bits";
import { useAdminAction } from "./use-action";

const MAX_ALIASES = 20;
const MAX_ALIAS_LENGTH = 40;

/** "ip 17, iphone17, , ip 17" → ["ip 17", "iphone17"] */
function readAliases(raw: string): string[] {
  const seen = new Set<string>();
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "" && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
}

/** La API responde "Ya existe un modelo con ese slug": el nombre arma la dirección, así que se dice así. */
function withFriendlyConflict<T>(r: Result<T>): Result<T> {
  if (r.ok || r.error.code !== "CONFLICT") return r;
  return { ok: false, error: { ...r.error, message: "Ya existe un modelo con ese nombre." } };
}

/**
 * Crear o editar un modelo de celular (WEB-13, solo admin). Lo usan "¿Cuál es tu celular?", la
 * compatibilidad de estuches, vidrios y cargadores, el modelo de cada celular y la retoma.
 */
export function PhoneModelForm({ model, brands }: { model?: PhoneModel; brands: string[] }) {
  const router = useRouter();
  const { run, pending, error, done, setError } = useAdminAction();

  return (
    <form
      className="space-y-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        const aliases = readAliases(String(fd.get("aliases") ?? ""));
        if (aliases.length > MAX_ALIASES) return setError(`Máximo ${MAX_ALIASES} formas de buscarlo.`);
        const long = aliases.find((a) => a.length > MAX_ALIAS_LENGTH);
        if (long) return setError(`“${long.slice(0, 20)}…” es muy largo: máximo ${MAX_ALIAS_LENGTH} letras por cada forma de buscarlo.`);

        const year = intField(fd, "releaseYear");
        const fields = {
          brand: textField(fd, "brand"),
          name: textField(fd, "name"),
          aliases,
          // Vacío: al crear no se manda; al editar se borra.
          releaseYear: year ?? (model ? null : undefined),
          // Vacío = "según la marca": la API lo deduce (Apple → iPhone; las demás → Android).
          os: (textField(fd, "os") as OperatingSystem | undefined) ?? null,
          // Vacío = todavía no se sabe: a ese celular solo le salen los accesorios que no dependen de un conector.
          connector: (textField(fd, "connector") as Connector | undefined) ?? null,
        };

        if (model) {
          run(async () => withFriendlyConflict(await updatePhoneModelAction(model.id, fields)), { success: "Modelo guardado." });
        } else {
          run(async () => withFriendlyConflict(await createPhoneModelAction(fields)), {
            refresh: false,
            onOk: (created) => router.push(`/admin/modelos/${created.id}?nuevo=1`),
          });
        }
      }}
    >
      <fieldset className="space-y-4 rounded-xl border bg-card p-4">
        <legend className="sr-only">Datos del modelo</legend>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="brand">Marca</Label>
            <input
              id="brand"
              name="brand"
              list="marcas-modelos"
              required
              maxLength={40}
              defaultValue={model?.brand}
              placeholder="Apple"
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="marcas-modelos">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>
          <div>
            <Label htmlFor="name">Nombre</Label>
            <input id="name" name="name" required maxLength={60} defaultValue={model?.name} placeholder="iPhone 17" autoComplete="off" className={inputClass} />
          </div>
        </div>
        <p className="-mt-2 text-[12px] text-muted-foreground">
          El nombre va sin la marca, como lo dice la gente: “Galaxy A56”, no “Samsung Galaxy A56”.
        </p>

        <div>
          <Label htmlFor="connector">Conector de carga</Label>
          <select id="connector" name="connector" defaultValue={model?.connector ?? ""} className={selectClass}>
            <option value="">Todavía no lo sé</option>
            {Object.entries(connectorLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Con el conector, a este celular le salen los cables y cargadores que le sirven. Sin él, solo los accesorios que no dependen de
            un conector.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="os">Sistema</Label>
            <select id="os" name="os" defaultValue={model?.os ?? ""} className={selectClass}>
              <option value="">Según la marca</option>
              <option value="ios">iPhone (iOS)</option>
              <option value="android">Android</option>
            </select>
          </div>
          <div>
            <Label htmlFor="releaseYear" optional>
              Año
            </Label>
            <input
              id="releaseYear"
              name="releaseYear"
              inputMode="numeric"
              pattern="20[1-9][0-9]"
              title="Un año entre 2010 y 2099"
              defaultValue={model?.releaseYear}
              placeholder="2025"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="aliases" optional>
            Otras formas de buscarlo (separadas por coma)
          </Label>
          <input
            id="aliases"
            name="aliases"
            defaultValue={model?.aliases.join(", ")}
            placeholder="ip 17, iphone17"
            autoComplete="off"
            className={inputClass}
          />
          <p className="mt-1 text-[12px] text-muted-foreground">Lo que escribe la gente: “ip 13”, “a55”. Ayuda al buscador.</p>
        </div>
      </fieldset>

      <FormMessage error={error} done={done} />
      <SubmitButton pending={pending} className="w-full">
        {model ? "Guardar cambios" : "Crear modelo"}
      </SubmitButton>
    </form>
  );
}
