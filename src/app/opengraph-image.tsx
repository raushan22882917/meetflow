import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Promisely — every promise made in a meeting gets done";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "radial-gradient(70% 60% at 50% 0%, #262626, #121212 70%)", color: "#ebebeb", fontFamily: "Georgia, serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: "#fafafa", color: "#121212", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, fontWeight: 800 }}>✓</div>
          <div style={{ fontSize: 40, fontWeight: 700, fontFamily: "sans-serif" }}>Promisely</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2 }}>Every promise made in a meeting gets done.</div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#9b9b9b", fontFamily: "sans-serif" }}>AI turns meetings into tasks, syncs them to your tools, and follows up until done.</div>
        </div>
      </div>
    ),
    size,
  );
}
