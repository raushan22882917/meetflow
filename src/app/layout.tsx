import "./globals.css";
import type { Metadata } from "next";
import { Newsreader } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
// Free serif standing in for a licensed display face: headings only.
const serif = Newsreader({ subsets: ["latin"], variable: "--font-serif", weight: ["500", "600", "700"], display: "swap" });

import type { Viewport } from "next";
import { BRAND, siteUrl } from "@/lib/brand";
import { JsonLd } from "@/components/seo/json-ld";
import { organizationLd, websiteLd } from "@/lib/seo";

const fullTitle = `${BRAND.name}: ${BRAND.tagline}`;
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: fullTitle, template: `%s | ${BRAND.name}` },
  description: BRAND.metaDescription,
  applicationName: BRAND.name,
  keywords: [...BRAND.keywords],
  authors: [{ name: BRAND.name }],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: BRAND.name, title: fullTitle, description: BRAND.metaDescription, url: "/", locale: "en_US" },
  twitter: { card: "summary_large_image", title: fullTitle, description: BRAND.metaDescription },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  category: "business",
};
export const viewport: Viewport = { themeColor: "#121212", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable} ${serif.variable}`}>
      <body>
        <JsonLd data={[organizationLd(), websiteLd()]} />
        {children}
      </body>
    </html>
  );
}
