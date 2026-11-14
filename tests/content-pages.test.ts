import { describe, expect, it } from "vitest";
import { COMPARISONS, CHECKED } from "@/lib/content/compare";
import { CONNECT_PAGES, isTaskTool } from "@/lib/content/connect";
import { GUIDES, guideBySlug, readingMinutes } from "@/lib/content/guides";
import sitemap from "@/app/sitemap";
import { abs } from "@/lib/brand";
import { llmsTxt } from "@/lib/llms";

describe("comparison pages", () => {
  it("every row fills both columns and every page cites official sources", () => {
    for (const c of COMPARISONS) {
      expect(c.rows.length).toBeGreaterThanOrEqual(8);
      for (const r of c.rows) { expect(r.us.length).toBeGreaterThan(10); expect(r.them.length).toBeGreaterThan(5); }
      expect(c.sources.length).toBeGreaterThan(0);
      for (const [, url] of c.sources) expect(url).toMatch(/^https:\/\//);
      expect(c.chooseThem.length).toBeGreaterThan(0); // fair: says when the other tool is the better pick
      expect(c.description.length).toBeLessThanOrEqual(175);
    }
  });
  it("never states a flat “No” about a competitor (we say “Not documented”)", () => {
    for (const c of COMPARISONS) for (const r of c.rows) expect(r.them).not.toMatch(/^no\b/i);
  });
  it("are in the sitemap and llms.txt with the check date", () => {
    const urls = sitemap().map((s) => s.url);
    expect(urls).toContain(abs("/compare"));
    for (const c of COMPARISONS) { expect(urls).toContain(abs(`/compare/${c.slug}`)); expect(llmsTxt()).toContain(abs(`/compare/${c.slug}`)); }
    expect(CHECKED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("integration pages", () => {
  it("each page explains prerequisites, updates and limits", () => {
    for (const p of CONNECT_PAGES) {
      expect(p.before.length).toBeGreaterThan(0);
      expect(p.syncBack.length).toBeGreaterThan(0);
      expect(p.limits.length).toBeGreaterThan(0);
      if (isTaskTool(p)) expect(p.fields?.length).toBeGreaterThan(2);
      expect(p.description.length).toBeLessThanOrEqual(175);
    }
  });
});

describe("guides", () => {
  it("have a short answer, related links that exist, and real reading times", () => {
    for (const g of GUIDES) {
      expect(g.tldr.length).toBeGreaterThan(40);
      for (const r of g.related) { expect(guideBySlug(r)).toBeTruthy(); expect(r).not.toBe(g.slug); }
      expect(readingMinutes(g)).toBeGreaterThanOrEqual(2);
    }
  });
});
