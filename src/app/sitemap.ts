export const dynamic = "force-dynamic";
import type { MetadataRoute } from "next";
import { abs } from "@/lib/brand";
import { GUIDES } from "@/lib/content/guides";
import { CONNECT_PAGES } from "@/lib/content/connect";
import { CHECKED, COMPARISONS } from "@/lib/content/compare";

/** Date the marketing pages last changed in a way that matters to search engines. Bump it when you edit their content. */
export const SITE_UPDATED = "2026-11-14";

export default function sitemap(): MetadataRoute.Sitemap {
  const fixed: [string, number, MetadataRoute.Sitemap[number]["changeFrequency"]][] = [["/", 1, "weekly"], ["/pricing", 0.9, "monthly"], ["/docs", 0.8, "weekly"], ["/connect", 0.8, "monthly"], ["/guides", 0.8, "monthly"], ["/compare", 0.7, "monthly"], ["/signup", 0.5, "yearly"], ["/privacy", 0.3, "yearly"], ["/terms", 0.3, "yearly"]];
  return [
    ...fixed.map(([p, priority, changeFrequency]) => ({ url: abs(p), lastModified: SITE_UPDATED, priority, changeFrequency })),
    ...GUIDES.map((g) => ({ url: abs(`/guides/${g.slug}`), lastModified: g.updated ?? g.published, priority: 0.7, changeFrequency: "monthly" as const })),
    ...COMPARISONS.map((c) => ({ url: abs(`/compare/${c.slug}`), lastModified: CHECKED, priority: 0.7, changeFrequency: "monthly" as const })),
    ...CONNECT_PAGES.map((p) => ({ url: abs(`/connect/${p.slug}`), lastModified: SITE_UPDATED, priority: 0.7, changeFrequency: "monthly" as const })),
  ];
}
