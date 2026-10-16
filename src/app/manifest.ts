export const dynamic = "force-dynamic";
import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return { name: `${BRAND.name}: ${BRAND.tagline}`, short_name: BRAND.name, description: BRAND.description, start_url: "/dashboard", display: "standalone", background_color: "#121212", theme_color: "#121212", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}
