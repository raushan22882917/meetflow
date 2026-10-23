import type { Metadata } from "next";
import { BRAND, abs } from "./brand";
import { PLAN_CARDS } from "@/components/plan-cards";
import { chatList, pmList } from "./integrations/enabled";

type Meta = { title: string; description: string; path: string; type?: "website" | "article"; noindex?: boolean; published?: string };

/** Per-page metadata with canonical URL, Open Graph and Twitter cards. Title gets the "| Brand" suffix from the root template. */
export function pageMeta({ title, description, path, type = "website", noindex, published }: Meta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: abs(path) },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { type, url: abs(path), title: `${title} | ${BRAND.name}`, description, siteName: BRAND.name, ...(published ? { publishedTime: published } : {}) },
    twitter: { card: "summary_large_image", title: `${title} | ${BRAND.name}`, description },
  };
}

/* ---------- JSON-LD builders (schema.org) ---------- */
export const organizationLd = () => ({
  "@context": "https://schema.org", "@type": "Organization", name: BRAND.name, url: abs("/"), logo: abs("/icon.svg"),
  description: BRAND.description,
});

export const websiteLd = () => ({ "@context": "https://schema.org", "@type": "WebSite", name: BRAND.name, url: abs("/"), description: BRAND.description, inLanguage: "en" });

export const softwareLd = () => ({
  "@context": "https://schema.org", "@type": "SoftwareApplication", name: BRAND.name, url: abs("/"),
  applicationCategory: "BusinessApplication", operatingSystem: "Web", description: BRAND.definition,
  featureList: [
    "AI extraction of action items, owners, deadlines and decisions from meeting transcripts",
    "English, Hindi and Hinglish support",
    "Meeting bot for Google Meet, Zoom and Microsoft Teams",
    `Two-way sync with ${pmList()}`,
    `Reminders and escalation on ${chatList()} and email`,
    "Searchable decision log, daily digest and weekly promises-kept report",
    "REST API, signed webhooks and an MCP server",
  ],
  offers: PLAN_CARDS.flatMap((p) => [
    { "@type": "Offer", name: `${p.name} (monthly)`, price: String(p.inr), priceCurrency: "INR", url: abs("/pricing"), availability: "https://schema.org/InStock" },
    ...(p.usd ? [{ "@type": "Offer", name: `${p.name} (monthly, USD)`, price: String(p.usd), priceCurrency: "USD", url: abs("/pricing"), availability: "https://schema.org/InStock" }, { "@type": "Offer", name: `${p.name} (yearly, USD)`, price: String(p.usdYear), priceCurrency: "USD", url: abs("/pricing"), availability: "https://schema.org/InStock" }] : []),
    ...(p.inrYear ? [{ "@type": "Offer", name: `${p.name} (yearly)`, price: String(p.inrYear), priceCurrency: "INR", url: abs("/pricing"), availability: "https://schema.org/InStock" }] : []),
  ]),
});

export const faqLd = (items: { q: string; a: string }[]) => ({
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
});

export const breadcrumbLd = (items: [string, string][]) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
});

export const articleLd = (a: { title: string; description: string; path: string; published: string; updated?: string }) => ({
  "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description, mainEntityOfPage: abs(a.path),
  datePublished: a.published, dateModified: a.updated ?? a.published, author: { "@type": "Organization", name: BRAND.name }, publisher: { "@type": "Organization", name: BRAND.name, logo: { "@type": "ImageObject", url: abs("/icon.svg") } },
});

export const howToLd = (name: string, description: string, steps: string[]) => ({
  "@context": "https://schema.org", "@type": "HowTo", name, description, step: steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
});
