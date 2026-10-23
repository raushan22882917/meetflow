import { describe, expect, it } from "vitest";
import { toSrt, toVtt, toTxt, toMd, clock } from "../src/lib/transcript-export";
import { lineMatches, parseQuery } from "../src/lib/search";

const segs = [
  { speaker: "Priya", text: "I'll finalize the pricing page by Wednesday.", start: 12.5, end: 16 },
  { speaker: "Rahul", text: "Main kal tak API docs bhej dunga.", start: 16, end: 0 },
  { speaker: "Priya", text: "Great.", start: 3725, end: 3727 },
];

describe("transcript export", () => {
  it("writes SRT with comma milliseconds and falls back when an end is missing", () => {
    const srt = toSrt(segs);
    expect(srt).toContain("1\n00:00:12,500 --> 00:00:16,000\nPriya: I'll finalize");
    expect(srt).toContain("2\n00:00:16,000 --> 00:00:24,000"); // no end: capped at +8s even though the next line is an hour away
  });
  it("writes VTT with a header, dot milliseconds and voice tags", () => {
    const v = toVtt(segs);
    expect(v.startsWith("WEBVTT")).toBe(true);
    expect(v).toContain("00:00:12.500 --> 00:00:16.000\n<v Priya>");
    expect(v).toContain("01:02:05.000 --> 01:02:07.000");
  });
  it("formats clock and text/markdown exports", () => {
    expect(clock(75)).toBe("1:15");
    expect(toTxt("Sync", segs)).toContain("[0:12] Priya:");
    expect(toMd("Sync", "2026-10-22", segs)).toContain("**Rahul** (0:16)");
  });
});

describe("transcript search", () => {
  it("requires every word, supports exact phrases and speaker filters", () => {
    const p = parseQuery("pricing wednesday");
    expect(lineMatches(segs[0].text, "Priya", p)).toBe(true);
    expect(lineMatches(segs[1].text, "Rahul", p)).toBe(false);
    expect(lineMatches(segs[0].text, "Priya", parseQuery('"pricing page"'))).toBe(true);
    expect(lineMatches(segs[0].text, "Priya", parseQuery('"page pricing"'))).toBe(false);
    expect(lineMatches(segs[1].text, "Rahul", parseQuery("speaker:rahul"))).toBe(true);
    expect(lineMatches(segs[0].text, "Priya", parseQuery("speaker:rahul"))).toBe(false);
    expect(lineMatches(segs[1].text, "Rahul", parseQuery("docs speaker:priya"))).toBe(false);
  });
});
