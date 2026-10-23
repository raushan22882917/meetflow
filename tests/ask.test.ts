import { describe, expect, it } from "vitest";
import { chunkSegments, rank, tokenize } from "../src/lib/ask";

const segs = [
  { speaker: "Priya", text: "Let's talk about the pricing page launch.", start: 0 },
  { speaker: "Rahul", text: "Pricing page needs the new plan names by Wednesday.", start: 20 },
  { speaker: "Priya", text: "Agreed. I'll own it.", start: 40 },
  { speaker: "Amit", text: "Separately, the webhook retries are failing in staging.", start: 300 },
  { speaker: "Rahul", text: "Main kal tak API docs bhej dunga.", start: 330 },
  { speaker: "Amit", text: "Thanks.", start: 350 },
  { speaker: "Priya", text: "Legal review on data retention is still open.", start: 600 },
];

describe("ask retrieval", () => {
  it("drops stop words and keeps Hinglish/Unicode words", () => {
    expect(tokenize("What did we decide about the pricing page?")).toEqual(["decide", "pricing", "page"]);
    expect(tokenize("kal tak docs")).toContain("docs");
  });
  it("chunks consecutive lines with overlap and records the start time", () => {
    const c = chunkSegments(segs, 3, 2);
    expect(c[0].start).toBe(0);
    expect(c[0].text.split("\n")).toHaveLength(3);
    expect(c[1].start).toBe(40);
  });
  it("ranks the chunk that actually mentions the topic first, and returns nothing for unrelated queries", () => {
    const chunks = chunkSegments(segs, 3, 2);
    const top = rank(chunks, "who owns the pricing page", 3);
    expect(top[0].text).toContain("pricing");
    expect(rank(chunks, "kubernetes cluster autoscaling", 3)).toHaveLength(0);
  });
});
