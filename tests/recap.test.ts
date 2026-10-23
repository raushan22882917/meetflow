import { describe, expect, it } from "vitest";
import { buildRecap } from "../src/lib/recap";
import { templateFocus, templateLabel, TEMPLATES } from "../src/lib/ai/templates";
import { buildPrompt } from "../src/lib/ai/extract";
import { parseExtraction } from "../src/lib/ai/extract";

describe("recap", () => {
  const r = buildRecap({ title: "Weekly sync", date: "2026-10-22", executiveSummary: "Agreed the launch plan.", summary: "• Launch Friday\n• Pricing page open", keyPoints: ["Launch date"], decisions: [{ text: "Postpone mobile release", decidedBy: "Anita" }], tasks: [{ title: "Finalize pricing page", owner: "Priya", due: "2026-10-28" }, { title: "Talk to legal" }], url: "https://x.test/m/1" });
  it("builds readable text with owners and unassigned work", () => {
    expect(r.subject).toBe("Recap: Weekly sync (2026-10-22)");
    expect(r.text).toContain("- Finalize pricing page - Priya, due 2026-10-28");
    expect(r.text).toContain("- Talk to legal - unassigned");
    expect(r.text).toContain("- Postpone mobile release (Anita)");
  });
  it("escapes HTML in titles and notes", () => {
    expect(buildRecap({ title: "<b>x</b>", date: "d", summary: "• a & b" }).html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

describe("templates", () => {
  it("adds the meeting-type focus to the extraction prompt", () => {
    const base = { meetingTitle: "t", meetingDate: new Date("2026-10-22"), members: [] };
    expect(buildPrompt({ ...base, template: "sales" })).toContain(TEMPLATES.sales.focus);
    expect(buildPrompt({ ...base, template: "general" })).not.toContain("Meeting type focus");
    expect(templateLabel("nope")).toBe("nope");
    expect(templateFocus(undefined)).toBe("");
  });
  it("accepts extractions with or without the new fields", () => {
    expect(parseExtraction({ summary: "• a" }).key_points).toEqual([]);
    expect(parseExtraction({ summary: "• a", executive_summary: "One line.", key_points: ["x"] }).executive_summary).toBe("One line.");
  });
});
