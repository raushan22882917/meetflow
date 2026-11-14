export const dynamic = "force-dynamic";
import type { MetadataRoute } from "next";
import { abs } from "@/lib/brand";

/** Signed-in app screens and the API: nothing for search engines there (they redirect to /login anyway). */
export const PRIVATE = [
  "/api/", "/dashboard", "/meetings", "/review", "/tasks", "/decisions", "/projects", "/inbox", "/activity", "/search", "/ask", "/files", "/digest",
  "/calendar", "/automations", "/integrations", "/settings", "/billing", "/team", "/analytics", "/audit", "/developers", "/onboarding", "/reset", "/verified",
];
// Public marketing and docs pages are open to search and AI answer engines alike (one combined group instead of one per bot).
export const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "CCBot", "Bytespider", "Amazonbot", "meta-externalagent"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: ["/", "/llms.txt", "/llms-full.txt"], disallow: PRIVATE },
    ],
    sitemap: abs("/sitemap.xml"),
  };
}
