import { ImageResponse } from "next/og";
import { getProduct, listProducts } from "@/lib/api";
import { categoryMeta } from "@/lib/categories";
import { formatCop } from "@/lib/format";

/**
 * Imagen al compartir un producto: nombre, precio y condición. No depende de que haya
 * foto real (hoy son de relleno); cuando lleguen las fotos se puede poner la foto aquí.
 */
export const alt = "Producto de Tienda Celu";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export async function generateStaticParams() {
  const { items } = await listProducts({ pageSize: 60 });
  return items.map((p) => ({ slug: p.slug }));
}

const pill = { display: "flex", alignItems: "center", padding: "8px 20px", borderRadius: 999, whiteSpace: "nowrap" } as const;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getProduct(slug);
  const prices = p?.variants.map((v) => v.priceCop) ?? [];
  const min = prices.length ? Math.min(...prices) : 0;
  const refurb = p?.variants.some((v) => v.condition.type === "reacondicionado");
  const nuevo = p?.variants.some((v) => v.condition.type === "nuevo");
  const tags = [
    p ? categoryMeta[p.category].label : null,
    refurb && nuevo ? "Nuevo y reacondicionado" : refurb ? "Reacondicionado" : nuevo ? "Nuevo" : null,
    p && p.warrantyMonths > 0 ? `${p.warrantyMonths} ${p.warrantyMonths === 1 ? "mes" : "meses"} de garantía` : null,
  ].filter(Boolean) as string[];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#f4f6f9",
          color: "#0f172a",
        }}
      >
        <div style={{ display: "flex", fontSize: 36, fontWeight: 800 }}>
          tienda<span style={{ color: "#2459e8" }}>celu</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {p && <div style={{ fontSize: 30, color: "#5b6b80" }}>{p.brand}</div>}
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.08, maxWidth: 1050 }}>{p?.name ?? "Tienda Celu"}</div>
          {min > 0 && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              {prices.length > 1 && <span style={{ fontSize: 32, color: "#5b6b80" }}>Desde</span>}
              <span style={{ fontSize: 64, fontWeight: 800, color: "#2459e8" }}>{formatCop(min)}</span>
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: 24 }}>
          {tags.map((t) => (
            <span key={t} style={{ ...pill, background: "#e8eefc", color: "#1e40af" }}>
              {t}
            </span>
          ))}
          <span style={{ ...pill, background: "#0e9f6e", color: "#ffffff" }}>Envíos desde Pereira</span>
        </div>
      </div>
    ),
    size,
  );
}
