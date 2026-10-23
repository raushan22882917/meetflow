import { describe, expect, it } from "vitest";
import { computeInsights } from "../src/lib/insights";

const segs = [
  { speaker: "Priya", text: "Should we ship the pricing page Friday? What about legal?", start: 0, end: 10 },
  { speaker: "Rahul", text: "Yes, pricing is ready.", start: 9.5, end: 14 },
  { speaker: "Priya", text: "Great, then Acme competitor mention stays out.", start: 14, end: 40 },
];
describe("conversation insights", () => {
  const r = computeInsights(segs, ["pricing", "legal", "zebra"]);
  it("computes talk share, turns and questions per speaker", () => {
    expect(r.speakers[0].speaker).toBe("Priya");
    expect(r.speakers[0].share + r.speakers[1].share).toBeGreaterThanOrEqual(99);
    expect(r.speakers[0].questions).toBe(2);
    expect(r.speakers[0].turns).toBe(2);
  });
  it("detects overlap as an interruption", () => { expect(r.interruptions).toBe(1); });
  it("counts tracked terms with the first timestamp and leaves absent ones at zero", () => {
    expect(r.trackers.find((t) => t.term === "pricing")).toEqual({ term: "pricing", count: 2, first: 0 });
    expect(r.trackers.find((t) => t.term === "zebra")?.count).toBe(0);
  });
});
