import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** PNG app icon (also the Organization logo in structured data: Google wants a raster logo of at least 112px). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0b0b" }}>
        <svg width="360" height="360" viewBox="0 0 64 64">
          <path d="M15 8h34a9 9 0 0 1 9 9v21a9 9 0 0 1-9 9H33.5l-12 10.6c-1.1 1-2.9.2-2.9-1.3V47H15a9 9 0 0 1-9-9V17a9 9 0 0 1 9-9z" fill="#fafafa" />
          <path d="M21 28.2l8 8L44 21" fill="none" stroke="#0b0b0b" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
