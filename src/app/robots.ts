export const dynamic = "force-dynamic";
import type { MetadataRoute } from "next";
import { abs } from "@/lib/brand";

const PRIVATE = ["/api/", "/dashboard", "/meetings", "/review", "/tasks", "/decisions", "/settings", "/billing", "/team", "/analytics", "/audit", "/developers", "/onboarding", "/reset", "/verified"];
// Public marketing/docs content is open to search and AI crawlers alike; the signed-in app and API are not.
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot", "Bytespider", "Amazonbot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      ...AI_BOTS.map((userAgent) => ({ userAgent, allow: ["/", "/llms.txt", "/llms-full.txt"], disallow: PRIVATE })),
    ],
    sitemap: abs("/sitemap.xml"),
    host: abs("/"),
  };
}
