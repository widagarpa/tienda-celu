"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import type { AdminSubcategory, Category } from "@tienda-celu/contracts";
import {
  createSubcategoryAction,
  deleteSubcategoryAction,
  reorderSubcategoriesAction,
  updateSubcategoryAction,
} from "@/actions/admin";
import { Label, TextField, selectClass } from "@/components/form/fields";
import { categoryMeta } from "@/lib/categories";
import { cn } from "@/lib/utils";
import { FormMessage, SubmitButton } from "./form-bits";
import { StatusPill } from "./ui";
import { useAdminAction } from "./use-action";

/** (0.17.0) Crear, renombrar, ordenar, desactivar y borrar subcategorías, agrupadas por categoría. */
export function SubcategoryManager({ items, categories }: { items: AdminSubcategory[]; categories: Category[] }) {
  const groups = categories.map((c) => ({ category: c, list: items.filter((s) => s.category === c) })).filter((g) => g.list.length > 0);
  return (
    <div className="space-y-5">
      <CreateForm categories={categories} />
      {groups.map((g) => (
        <section key={g.category}>
          <h2 className="mb-2 text-[15px] font-bold">{categoryMeta[g.category].label}</h2>
          <CategoryList list={g.list} />
        </section>
      ))}
    </div>
  );
}

function CreateForm({ categories }: { categories: Category[] }) {
  const { run, pending, error, done } = useAdminAction();
  return (
    <form
      method="post"
      className="space-y-3 rounded-xl border bg-card p-3.5"
      onSubmit={(ev) => {
        ev.preventDefault();
        const form = ev.currentTarget;
        const fd = new FormData(form);
        run(() => createSubcategoryAction({ category: fd.get("category"), label: fd.get("label") }), {
          success: "Creada. Sale en la tienda cuando un producto la tenga.",
          onOk: () => form.reset(),
        });
      }}
    >
      <p className="text-[15px] font-bold">Nueva subcategoría</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="new-sub-category">Categoría</Label>
          <select id="new-sub-category" name="category" className={selectClass} defaultValue="accesorios">
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryMeta[c].label}
              </option>
            ))}
          </select>
        </div>
        <TextField name="label" id="new-sub-label" label="Nombre" required maxLength={40} placeholder="Power banks" autoComplete="off" />
      </div>
      <FormMessage error={error} done={done} />
      <SubmitButton pending={pending} className="h-11 w-full">
        <Plus className="size-4" aria-hidden /> Agregar
      </SubmitButton>
    </form>
  );
}

function CategoryList({ list }: { list: AdminSubcategory[] }) {
  const move = useAdminAction();
  const [open, setOpen] = useState<string | null>(null);
  const swap = (i: number, j: number) => {
    const ids = list.map((s) => s.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    move.run(() => reorderSubcategoriesAction({ category: list[0].category, ids }));
  };
  return (
    <>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {list.map((s, i) => (
          <li key={s.id} className={cn(!s.isActive && "bg-muted/50")}>
            <div className="flex items-center gap-1 py-1.5 pr-1.5 pl-3.5">
              <button
                type="button"
                onClick={() => setOpen(open === s.id ? null : s.id)}
                aria-expanded={open === s.id}
                className="min-w-0 flex-1 py-1.5 text-left"
              >
                <span className={cn("block truncate font-semibold", !s.isActive && "text-muted-foreground")}>{s.label}</span>
                <span className="block text-[12px] text-muted-foreground">
                  {s.productCount} {s.productCount === 1 ? "producto" : "productos"}
                </span>
              </button>
              {!s.isActive && <StatusPill tone="neutral">Desactivada</StatusPill>}
              <button
                type="button"
                aria-label={`Subir ${s.label}`}
                disabled={i === 0 || move.pending}
                onClick={() => swap(i, i - 1)}
                className="grid size-10 place-items-center rounded-full hover:bg-accent disabled:opacity-30"
              >
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Bajar ${s.label}`}
                disabled={i === list.length - 1 || move.pending}
                onClick={() => swap(i, i + 1)}
                className="grid size-10 place-items-center rounded-full hover:bg-accent disabled:opacity-30"
              >
                <ArrowDown className="size-4" aria-hidden />
              </button>
            </div>
            {open === s.id && (
              <div className="border-t p-3.5">
                <SubcategoryEdit sub={s} />
              </div>
            )}
          </li>
        ))}
      </ul>
      <FormMessage error={move.error} />
    </>
  );
}

function SubcategoryEdit({ sub }: { sub: AdminSubcategory }) {
  const save = useAdminAction();
  const toggle = useAdminAction();
  const remove = useAdminAction();
  const used = sub.productCount > 0;
  return (
    <div className="space-y-3">
      <form
        method="post"
        className="space-y-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const label = new FormData(ev.currentTarget).get("label");
          save.run(() => updateSubcategoryAction(sub.id, { label }), { success: "Guardado. Los enlaces viejos siguen sirviendo." });
        }}
      >
        <TextField name="label" id={`label-${sub.id}`} label="Nombre" defaultValue={sub.label} required maxLength={40} />
        <FormMessage error={save.error} done={save.done} />
        <SubmitButton pending={save.pending} variant="secondary" className="h-11 w-full">
          Guardar nombre
        </SubmitButton>
      </form>
      <div className="grid gap-2 border-t pt-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={toggle.pending}
          onClick={() => toggle.run(() => updateSubcategoryAction(sub.id, { isActive: !sub.isActive }))}
          className="h-11 rounded-lg bg-secondary text-sm font-semibold hover:bg-accent"
        >
          {sub.isActive ? "Desactivar" : "Activar"}
        </button>
        <button
          type="button"
          disabled={remove.pending || used}
          onClick={() => {
            if (!confirm(`¿Borrar “${sub.label}”? No se puede deshacer.`)) return;
            remove.run(() => deleteSubcategoryAction(sub.id));
          }}
          className="h-11 rounded-lg bg-destructive/10 text-sm font-semibold text-destructive hover:bg-destructive/20 disabled:opacity-40"
        >
          Borrar
        </button>
      </div>
      <p className="text-[12px] text-muted-foreground">
        {used
          ? "Tiene productos, así que no se puede borrar: desactívala y deja de salir en filtros (los productos la conservan)."
          : "Desactivada deja de salir en filtros y en el formulario de productos."}
      </p>
      <FormMessage error={toggle.error ?? remove.error} />
    </div>
  );
}
