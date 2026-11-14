import { ImageResponse } from "next/og";

export const runtime = "edge";

/** Social preview image for any page: /og?title=…&eyebrow=…  (1200×630). */
export function GET(req: Request) {
  const u = new URL(req.url);
  // The built-in image font has no ₹ glyph, so amounts are written "Rs 999" in the picture (the page itself keeps ₹).
  const title = (u.searchParams.get("title") || "Every meeting, followed through.").replace(/₹\s?/g, "Rs ").slice(0, 110);
  const eyebrow = (u.searchParams.get("eyebrow") || "AI meeting notes & follow-up").slice(0, 60);
  const size = title.length > 70 ? 60 : title.length > 40 ? 72 : 84;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "radial-gradient(70% 60% at 50% 0%, #262626, #0b0b0b 70%)", color: "#f2f2f2", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="60" height="60" viewBox="0 0 64 64"><path d="M15 8h34a9 9 0 0 1 9 9v21a9 9 0 0 1-9 9H33.5l-12 10.6c-1.1 1-2.9.2-2.9-1.3V47H15a9 9 0 0 1-9-9V17a9 9 0 0 1 9-9z" fill="#fafafa" /><path d="M21 28.2l8 8L44 21" fill="none" stroke="#0b0b0b" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <div style={{ fontSize: 38, fontWeight: 700 }}>Notemaker</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 26, color: "#fb923c", textTransform: "uppercase", letterSpacing: 4 }}>{eyebrow}</div>
          <div style={{ marginTop: 20, fontSize: size, fontWeight: 600, lineHeight: 1.05, letterSpacing: -2 }}>{title}</div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#8f8f8f" }}>notemaker.autobot360.com · English, Hindi & Hinglish</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=86400, s-maxage=604800, immutable" } },
  );
}
