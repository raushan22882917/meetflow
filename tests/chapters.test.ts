import { describe, expect, it } from "vitest";
import { normalizeChapters } from "@/lib/chapters";
import { extractionSchema } from "@/lib/ai/schema";

const segs = [{ start: 2 }, { start: 30 }, { start: 95 }, { start: 180 }, { start: 240 }];

describe("normalizeChapters", () => {
  it("sorts, snaps to real lines and starts at the first line", () => {
    const out = normalizeChapters([{ title: "Launch plan", start: 178 }, { title: "Intro", start: 10 }, { title: "Pricing", start: 90 }], segs);
    expect(out).toEqual([{ title: "Intro", start: 2 }, { title: "Pricing", start: 95 }, { title: "Launch plan", start: 180 }]);
  });
  it("drops blanks and chapters that land on the same line", () => {
    const out = normalizeChapters([{ title: "A", start: 0 }, { title: "  ", start: 30 }, { title: "B", start: 31 }, { title: "C", start: 29 }], segs);
    expect(out.map((c) => c.title)).toEqual(["A", "C"]); // B and C both snap to the 30s line; the earlier one wins
  });
  it("returns nothing for bad input or an empty transcript", () => {
    expect(normalizeChapters("nope", segs)).toEqual([]);
    expect(normalizeChapters([{ title: "A", start: 0 }], [])).toEqual([]);
  });
});

describe("extraction chapters", () => {
  const base = { summary: "• x", key_points: [], decisions: [], action_items: [], open_questions: [], risks_or_blockers: [] };
  it("defaults to no chapters when the model leaves them out", () => {
    expect(extractionSchema.parse(base).chapters).toEqual([]);
  });
  it("ignores a malformed chapters field instead of failing the meeting", () => {
    expect(extractionSchema.parse({ ...base, chapters: "oops" }).chapters).toEqual([]);
  });
  it("keeps valid chapters", () => {
    expect(extractionSchema.parse({ ...base, chapters: [{ title: "Pricing", start: 12 }] }).chapters).toEqual([{ title: "Pricing", start: 12 }]);
  });
});
