import { describe, expect, it } from "vitest";
import { BRAND, abs } from "@/lib/brand";
import { articleLd, breadcrumbLd, faqLd, ids, ogImage, organizationLd, pageMeta, softwareLd, websiteLd } from "@/lib/seo";
import { FAQS } from "@/lib/content/faq";
import { GUIDES } from "@/lib/content/guides";
import { CONNECT_PAGES } from "@/lib/content/connect";
import { llmsFullTxt, llmsTxt } from "@/lib/llms";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { PLAN_CARDS, COMPARE } from "@/components/plan-cards";
import { PLANS } from "@/lib/plans";

describe("brand", () => {
  it("has a quotable definition that names the product and its core claims", () => {
    expect(BRAND.definition.startsWith(`${BRAND.name} is`)).toBe(true);
    for (const w of ["action items", "owners", "deadlines", "Jira", "Hinglish"]) expect(BRAND.definition).toContain(w);
    expect(BRAND.description.length).toBeLessThanOrEqual(300);
  });
  it("builds absolute URLs on the production domain", () => expect(abs("/pricing")).toMatch(/^https:\/\/[^/]+\/pricing$/));
});

describe("structured data", () => {
  it("SoftwareApplication carries every plan price in INR (monthly and yearly)", () => {
    const ld: any = softwareLd();
    expect(ld["@type"]).toBe("SoftwareApplication");
    const prices = ld.offers.map((o: any) => `${o.priceCurrency}${o.price}`);
    expect(prices).toEqual(expect.arrayContaining(["INR0", "INR999", "INR9990", "INR2999", "INR29990"]));
    expect(ld.featureList.length).toBeGreaterThan(5);
  });
  it("FAQPage mirrors the visible FAQ exactly", () => {
    const ld: any = faqLd(FAQS);
    expect(ld.mainEntity).toHaveLength(FAQS.length);
    expect(ld.mainEntity[0].name).toBe(FAQS[0].q);
    expect(ld.mainEntity[0].acceptedAnswer.text).toBe(FAQS[0].a);
  });
  it("breadcrumbs are ordered with absolute URLs; articles and how-tos are well-formed", () => {
    const b: any = breadcrumbLd([["Home", "/"], ["Guides", "/guides"]]);
    expect(b.itemListElement.map((i: any) => i.position)).toEqual([1, 2]);
    expect(b.itemListElement[1].item).toBe(abs("/guides"));
    const a: any = articleLd({ title: "t", description: "d", path: "/guides/x", published: "2026-10-16" });
    expect(a.datePublished).toBe("2026-10-16");
    expect(a.image).toContain("/og?");
    expect((organizationLd() as any).url).toBe(abs("/"));
    // One connected graph: the site and the product point at the organization by @id; the logo is a raster image.
    expect((organizationLd() as any)["@id"]).toBe(ids.org());
    expect((websiteLd() as any).publisher["@id"]).toBe(ids.org());
    expect((softwareLd() as any).publisher["@id"]).toBe(ids.org());
    expect((organizationLd() as any).logo.url).toBe(abs("/apple-icon"));
  });
  it("every FAQ and guide answer stands alone (no dangling references)", () => {
    for (const f of [...FAQS, ...GUIDES.flatMap((g) => g.faqs)]) { expect(f.q.endsWith("?")).toBe(true); expect(f.a.length).toBeGreaterThan(40); expect(f.a).not.toMatch(/\bsee above\b|\bas mentioned\b/i); }
  });
});

describe("social images", () => {
  it("every page gets its own Open Graph and Twitter image", () => {
    const m: any = pageMeta({ title: "Pricing", description: "d", path: "/pricing" });
    expect(m.openGraph.images[0].url).toBe(ogImage("Pricing"));
    expect(m.openGraph.images[0].width).toBe(1200);
    expect(m.twitter.images[0]).toBe(ogImage("Pricing"));
  });
});

describe("page metadata", () => {
  it("sets canonical, Open Graph and robots", () => {
    const m: any = pageMeta({ title: "Pricing", description: "d", path: "/pricing" });
    expect(m.alternates.canonical).toBe(abs("/pricing"));
    expect(m.openGraph.url).toBe(abs("/pricing"));
    expect(m.robots.index).toBe(true);
    expect((pageMeta({ title: "x", description: "d", path: "/login", noindex: true }) as any).robots.index).toBe(false);
  });
});

describe("content catalogue", () => {
  it("has unique slugs and complete entries", () => {
    for (const list of [GUIDES.map((g) => g.slug), CONNECT_PAGES.map((p) => p.slug)]) expect(new Set(list).size).toBe(list.length);
    expect(GUIDES.length).toBeGreaterThanOrEqual(5);
    for (const g of GUIDES) { expect(g.title.length).toBeLessThanOrEqual(75); expect(g.description.length).toBeLessThanOrEqual(175); expect(g.faqs.length).toBeGreaterThan(0); }
    for (const p of CONNECT_PAGES) { expect(p.steps.length).toBeGreaterThan(0); expect(p.what.length).toBeGreaterThan(0); }
    expect(CONNECT_PAGES.map((p) => p.slug)).toEqual(expect.arrayContaining(["jira", "asana", "trello", "notion", "slack", "teams", "whatsapp"]));
    expect(CONNECT_PAGES.map((p) => p.slug)).not.toEqual(expect.arrayContaining(["linear"])); // hidden from the public list
  });
});

describe("llms.txt, sitemap, robots", () => {
  it("llms.txt follows the format and links every guide and integration", () => {
    const t = llmsTxt();
    expect(t.startsWith(`# ${BRAND.name}\n\n> `)).toBe(true);
    for (const g of GUIDES) expect(t).toContain(abs(`/guides/${g.slug}`));
    for (const p of CONNECT_PAGES) expect(t).toContain(abs(`/connect/${p.slug}`));
    expect(t).toContain(abs("/api/v1/openapi.json"));
    expect(llmsFullTxt()).toContain("X-Webhook-Signature");
  });
  it("sitemap lists marketing, guides and integrations, never the app or API", () => {
    const urls = sitemap().map((s) => s.url);
    expect(urls).toContain(abs("/pricing"));
    expect(urls).toContain(abs(`/guides/${GUIDES[0].slug}`));
    expect(urls.some((u) => /\/(dashboard|api|settings)/.test(u))).toBe(false);
    expect(new Set(urls).size).toBe(urls.length);
    expect(sitemap().every((s) => s.lastModified)).toBe(true);
  });
  it("robots welcomes search + AI crawlers on public pages and blocks the app", () => {
    const r: any = robots();
    const agents = r.rules.flatMap((x: any) => x.userAgent);
    for (const a of ["*", "GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"]) expect(agents).toContain(a);
    expect(r.rules[0].disallow).toEqual(expect.arrayContaining(["/api/", "/dashboard"]));
    expect(r.sitemap).toBe(abs("/sitemap.xml"));
    expect(r.host).toBeUndefined(); // non-standard directive
    expect(r.rules).toHaveLength(2); // one group for everyone, one combined AI-crawler group (no 13x repetition)
    expect(r.rules[0].disallow).toEqual(expect.arrayContaining(["/inbox", "/integrations", "/ask"]));
  });
});

describe("marketing claims match what the product enforces", () => {
  it("plan prices and limits agree with lib/plans", () => {
    for (const p of PLAN_CARDS) { const real = PLANS[p.key.toUpperCase() as keyof typeof PLANS]; expect(p.inr).toBe(real.inr); expect(p.inrYear).toBe(real.inrYear); }
    expect(PLAN_CARDS[0].features.join(" ")).toContain(`${PLANS.FREE.aiQuestions} AI questions`);
    expect(COMPARE.find((r) => r[0] === "Users")).toEqual(["Users", "1", "1", "5"]);
    expect(COMPARE.find((r) => r[0] === "Recording hours a month")).toEqual(["Recording hours a month", "1", "8", "25"]);
  });
  it("does not claim paid-only gating the code doesn't enforce", () => {
    const text = JSON.stringify(PLAN_CARDS) + JSON.stringify(COMPARE);
    expect(text).not.toMatch(/priority support|SOC ?2|\bSLA\b|99\.9/i);
    expect(COMPARE.find((r) => r[0].startsWith("Meeting bot"))?.slice(1)).toEqual(["✓", "✓", "✓"]);
    expect(COMPARE.find((r) => r[0] === "WhatsApp reminders")?.slice(1)).toEqual(["—", "✓", "✓"]);
  });
  it("no leftover old brand in user-facing content", () => {
    const all = JSON.stringify([FAQS, GUIDES, CONNECT_PAGES, PLAN_CARDS, BRAND]);
    expect(all).not.toMatch(/ActionFlow|Promisely/);
  });
  it("doesn't promise Microsoft sign-in or Outlook Calendar while they are not enabled", () => {
    const all = JSON.stringify([FAQS, GUIDES, CONNECT_PAGES, PLAN_CARDS]) + llmsTxt() + llmsFullTxt();
    expect(all).not.toMatch(/Outlook|Microsoft (and|sign)|Google and Microsoft/);
    expect(CONNECT_PAGES.map((p) => p.slug)).not.toContain("outlook-calendar");
    expect(all).toContain("Microsoft Teams"); // Teams uses a webhook and stays
  });
  it("only advertises the enabled integrations", () => {
    const all = JSON.stringify([FAQS, GUIDES, PLAN_CARDS, BRAND]) + llmsTxt() + llmsFullTxt();
    for (const hidden of ["Linear", "Todoist", "Monday", "Discord", "Telegram", "GitHub Issues", "Google Chat"]) expect(all, hidden).not.toContain(hidden);
    for (const shown of ["Jira", "Asana", "Trello", "Notion", "Slack", "WhatsApp"]) expect(all, shown).toContain(shown);
  });
});
