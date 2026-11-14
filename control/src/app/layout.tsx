import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Autobot360 Control", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
