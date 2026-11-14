import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Notemaker: every meeting, followed through. AI meeting notes and follow-up.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "radial-gradient(70% 60% at 50% 0%, #262626, #121212 70%)", color: "#ebebeb", fontFamily: "Georgia, serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 64 64"><path d="M15 8h34a9 9 0 0 1 9 9v21a9 9 0 0 1-9 9H33.5l-12 10.6c-1.1 1-2.9.2-2.9-1.3V47H15a9 9 0 0 1-9-9V17a9 9 0 0 1 9-9z" fill="#fafafa" /><path d="M21 28.2l8 8L44 21" fill="none" stroke="#121212" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <div style={{ fontSize: 40, fontWeight: 700, fontFamily: "sans-serif" }}>Notemaker</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2 }}>Every meeting, followed through.</div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#9b9b9b", fontFamily: "sans-serif" }}>AI meeting notes that turn calls into tasks, sync them to your tools, and follow up until done.</div>
        </div>
      </div>
    ),
    size,
  );
}
