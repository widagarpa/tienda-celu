import { ImageResponse } from "next/og";

/** Imagen al compartir la tienda (WhatsApp, Instagram, Facebook). Colores de Vitrina. */
export const alt = "Tienda Celu — Celulares nuevos y reacondicionados, forros y accesorios en Pereira";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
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
          color: "#ffffff",
          background: "linear-gradient(135deg, #1e40af 0%, #2459e8 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 20,
              background: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ width: 30, height: 48, borderRadius: 7, border: "5px solid #2459e8", display: "flex" }} />
          </div>
          <div style={{ fontSize: 44, fontWeight: 800, display: "flex" }}>
            tienda<span style={{ color: "#bcd0ff" }}>celu</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.05, maxWidth: 940 }}>Celulares con garantía, a precio de verdad</div>
          <div style={{ fontSize: 34, opacity: 0.9 }}>Nuevos y reacondicionados · Forros · Vidrio templado · Accesorios</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 28 }}>
          <span style={{ background: "rgba(255,255,255,0.16)", padding: "10px 22px", borderRadius: 999 }}>Pereira</span>
          <span style={{ background: "rgba(255,255,255,0.16)", padding: "10px 22px", borderRadius: 999 }}>Envíos a toda Colombia</span>
          <span style={{ background: "rgba(255,255,255,0.16)", padding: "10px 22px", borderRadius: 999 }}>Compra por WhatsApp</span>
        </div>
      </div>
    ),
    size,
  );
}
