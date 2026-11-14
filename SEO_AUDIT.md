# SEO audit: notemaker.autobot360.com

**Date:** 2026-11-14 · **Business type:** SaaS (pricing, integrations, docs, sign-up) · **Method:** live crawl of the public pages with curl, plus a review of the Next.js code (metadata, robots, sitemap, structured data, llms.txt).

No Google Search Console, PageSpeed, CrUX or backlink data was available, so traffic, indexing status, Core Web Vitals field data and links are **not measured** here.

## SEO health score: 70 / 100 (before fixes)

| Category | Weight | Score | Why |
|---|---|---|---|
| Technical SEO | 22% | 72 | HTTPS + redirect fine, sitemap + robots present, canonicals correct. No security headers, `X-Powered-By` exposed, robots.txt duplicated 13× with a non-standard `Host` line, sitemap has no `lastmod` on most URLs |
| Content quality | 23% | 62 | Home ~1,500 words, docs ~2,800. Integration pages ~260 words and guides ~400 words are thin. The homepage redesign removed the quotable "What is Notemaker?" definition |
| On-page SEO | 20% | 70 | One H1 per page, titles mostly 55-70 chars. Home and Pricing descriptions are 245-252 chars (cut off in results); Integrations title is 96 chars; homepage H1 has no product keyword |
| Schema | 10% | 70 | Organization, WebSite, SoftwareApplication with offers, Article, BreadcrumbList all present. **HowTo on integration pages is deprecated** (no rich result since 2023). Entities aren't linked with `@id`; logo is an SVG |
| Performance | 10% | 75 | TTFB 0.25-0.42 s, HTML compressed (home 48 KB over the wire). Not measured: LCP/INP/CLS |
| AI search readiness | 10% | 80 | llms.txt and llms-full.txt, AI crawlers explicitly allowed, clear definition in llms.txt. Typo "Free free" in llms.txt; no definition block on the homepage |
| Images | 5% | 60 | **Only the homepage has an Open Graph image**: every other page shares with no preview picture. The OG image still shows the old headline |

## Findings and fixes

### High
1. **No social preview image on subpages.** `pageMeta()` sets `openGraph` without `images`, which replaces the root image. → Per-page OG images generated from each page's title (`/og?title=…`), added to Open Graph and Twitter tags.
2. **Deprecated HowTo schema** on the 10 integration pages. → Removed; steps stay on the page as normal content.
3. **Meta descriptions over 160 chars** (Home 245, Pricing 252, Docs 166). → Rewritten to ≤160 with the main keyword first; the long text is still used in structured data.
4. **Homepage lost its definition paragraph** (the sentence AI answer engines quote). → Added a short "What is Notemaker?" section with the definition and key facts.

### Medium
5. **No security headers.** → `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`; `X-Powered-By` removed.
6. **robots.txt repeated 13 times** and `Host:` is non-standard. → One group for all crawlers plus one combined AI-crawler group; `Host` removed; app-only paths added (`/inbox`, `/search`, `/files`, `/calendar`, `/ask`, `/activity`, `/automations`, `/integrations`, `/digest`, `/projects`).
7. **Sitemap `lastmod` missing** on most URLs. → Real dates for every URL.
8. **Integrations title 96 chars.** → Shortened.
9. **Homepage H1 has no keyword** ("Every meeting, followed through."). → Keyword eyebrow above the H1 ("AI meeting notes & follow-up"), H1 unchanged for design.
10. **Structured data not connected.** → `@id` graph linking Organization ↔ WebSite ↔ SoftwareApplication; raster logo (PNG) for Organization; Article gets an image.
11. **OG image text outdated.** → Updated to the current headline.

### Low
12. llms.txt "Free free" typo. → Fixed.
13. FAQPage markup on several pages: Google no longer shows FAQ rich results (May 2026). Informational only; kept, no change.

### Content gaps (fixed in the follow-up)
- **Integration pages** went from ~260 to ~470-580 words each: what it does, prerequisites, a field-by-field table of what's sent, what comes back and how fast, setup steps, and an honest "Good to know" list of limits. Every claim was checked against the integration code. While doing that, five wrong claims were corrected (Jira webhooks aren't registered automatically; Notion rows carry no meeting link; Trello members need manual mapping; Asana/Trello priority is text only; the Sheets owner column isn't updated on reassign).
- **Guides** went from ~400 to ~580-970 words each, with a short-answer box, table of contents, tables, checklists, more FAQs, "updated" dates, a "Notemaker team" byline and related-guide links. They stop short of the 1,200-word target rather than adding filler.
- **Comparison pages** added: /compare plus Notemaker vs Otter.ai, vs Fireflies.ai and vs Fathom. Competitor facts come only from each vendor's own pages (linked on the page), dated 2026-11-14, with "Not documented" instead of "No" and a fair "Choose them if" section.
- **Free-plan claim corrected** in 5 places: the site said "5 meetings a month"; the code enforces 1 hour of recording a month.

### Still open
- **Search Console and Bing Webmaster Tools** need your login: add the site and submit the sitemap.
- **A named author** (real person, role) on guides would strengthen E-E-A-T; they currently say "By the Notemaker team".
- **Re-check competitor facts every few months** (prices especially) and bump `CHECKED` in `src/lib/content/compare.ts`.
- **Measure Core Web Vitals** (PageSpeed / CrUX) once traffic exists.

## How we'll know it worked (check in 2-4 weeks)
- Search Console → Pages: all 23 sitemap URLs indexed; no "Duplicate without canonical".
- Shares on Slack/LinkedIn/WhatsApp of any page show a preview image (test with opengraph.xyz).
- Rich Results Test: no HowTo warnings; Organization logo detected.
- securityheaders.com grade improves from F to A.
- Search Console → Performance: impressions for "AI meeting notes", "meeting action items", "Hinglish meeting notes" start appearing.
