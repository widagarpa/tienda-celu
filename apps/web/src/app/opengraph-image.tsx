import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Imagen al compartir la tienda (WhatsApp, Instagram, Facebook): el logo completo y los colores de marca. */
export const alt = "Tienda Celu Pereira — Celulares nuevos y reacondicionados, forros y accesorios";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const logo = await readFile(join(process.cwd(), "public/brand/logo.jpg"));
  const logoSrc = `data:image/jpeg;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 48, padding: "0 72px 0 40px", background: "#ffffff" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse solo entiende <img> */}
        <img src={logoSrc} width={520} height={520} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 24, width: 560, color: "#04425b" }}>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.08 }}>Celulares con garantía, a precio de verdad</div>
          <div style={{ fontSize: 30, color: "#4a6876" }}>Nuevos y reacondicionados · Forros · Vidrio templado · Accesorios</div>
          <div style={{ display: "flex", gap: 14, fontSize: 26, fontWeight: 700 }}>
            <span style={{ background: "#e75b29", color: "#ffffff", padding: "10px 22px", borderRadius: 999 }}>Pereira</span>
            <span style={{ background: "#f5f5f7", padding: "10px 22px", borderRadius: 999 }}>Envíos a toda Colombia</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
