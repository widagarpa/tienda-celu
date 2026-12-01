import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import type { PhoneModel } from "@tienda-celu/contracts";
import { EmptyState, PageHeader, PageSkeleton, StatusPill } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/api";
import { connectorShortLabel } from "@/lib/admin/labels";
import { listPhoneModels } from "@/lib/api";

export const metadata: Metadata = { title: "Modelos de celular" };

/** WEB-13: los modelos de "¿Cuál es tu celular?", por marca. Solo el admin los crea y edita. */
export default function PhoneModelsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PhoneModelsPageView />
    </Suspense>
  );
}

function details(m: PhoneModel): string {
  return [
    m.os === "ios" ? "iPhone" : m.os === "android" ? "Android" : null,
    m.connector ? connectorShortLabel[m.connector] : null,
    m.releaseYear ? String(m.releaseYear) : null,
    m.aliases.length > 0 ? `busca: ${m.aliases.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

async function PhoneModelsPageView() {
  await requireStaff("admin");
  const { items } = await listPhoneModels();
  const byBrand = new Map<string, PhoneModel[]>();
  for (const m of items) byBrand.set(m.brand, [...(byBrand.get(m.brand) ?? []), m]);
  const withoutConnector = items.filter((m) => !m.connector).length;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/mas", label: "Más" }}
        title="Modelos de celular"
        subtitle={`${items.length} en “¿Cuál es tu celular?”, la compatibilidad y la retoma`}
        action={
          <Link
            href="/admin/modelos/nuevo"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground"
          >
            <Plus className="size-4" aria-hidden /> Nuevo
          </Link>
        }
      />

      {withoutConnector > 0 && (
        <p className="mb-3 rounded-lg bg-amber-100 px-3 py-2 text-[13px] text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
          {withoutConnector === 1 ? "1 modelo no tiene" : `${withoutConnector} modelos no tienen`} conector: a{" "}
          {withoutConnector === 1 ? "ese" : "esos"} no les salen los cables ni los cargadores con cable.
        </p>
      )}

      {items.length === 0 ? (
        <EmptyState>Todavía no hay modelos de celular.</EmptyState>
      ) : (
        <div className="space-y-4">
          {[...byBrand].map(([brand, models]) => (
            <section key={brand} aria-label={brand}>
              <h2 className="mb-1.5 text-[13px] font-bold text-muted-foreground">
                {brand} · {models.length}
              </h2>
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {models.map((m) => (
                  <li key={m.id}>
                    <Link href={`/admin/modelos/${m.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{m.name}</span>
                        <span className="block truncate text-[12.5px] text-muted-foreground">{details(m) || "Sin datos"}</span>
                      </span>
                      {!m.connector && (
                        <StatusPill tone="warn" className="h-5.5 text-[11.5px]">
                          Sin conector
                        </StatusPill>
                      )}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
