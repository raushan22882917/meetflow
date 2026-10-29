import { describe, expect, it } from "vitest";
import { BPS, GAP_SEC, TrackMap, humansLeft, mergeSegments, remapSegments } from "../worker/src/discord-track";
import { newCode } from "../src/lib/discord";

describe("discord tracks", () => {
  it("maps stitched audio back to the real call time", () => {
    const m = new TrackMap();
    m.begin(10); m.add(2 * BPS); // 2 s of speech that started 10 s into the call
    const gap = m.begin(65); m.add(3 * BPS); // 3 s starting at 1:05, after a 0.3 s silence gap
    expect(gap).toBe(Math.round(GAP_SEC * BPS / 4) * 4);
    expect(m.speechSeconds).toBeCloseTo(5, 5);
    expect(m.toReal(0.5)).toBeCloseTo(10.5, 3);
    expect(m.toReal(2.3 + 0.4)).toBeCloseTo(65.4, 3);
  });
  it("labels, remaps and orders segments from several people", () => {
    const a = new TrackMap(); a.begin(5); a.add(4 * BPS);
    const b = new TrackMap(); b.begin(1); b.add(2 * BPS);
    const segs = mergeSegments([...remapSegments(a, "Priya", [{ text: " hello team ", start: 0, end: 2 }, { text: "  ", start: 2, end: 3 }]), ...remapSegments(b, "Rahul", [{ text: "hi", start: 0, end: 1 }])]);
    expect(segs.map((s) => [s.speaker, s.text, Math.round(s.start)])).toEqual([["Rahul", "hi", 1], ["Priya", "hello team", 5]]);
  });
  it("leaves only after the whole grace period alone", () => {
    expect(humansLeft(0, 1000, 30_000, 60_000)).toBe(false);
    expect(humansLeft(0, 1000, 61_000, 60_000)).toBe(true);
    expect(humansLeft(2, 1000, 61_000, 60_000)).toBe(false);
    expect(humansLeft(0, 0, 61_000, 60_000)).toBe(false);
  });
  it("makes link codes people can read out loud", () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
});
