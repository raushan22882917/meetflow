import { describe, expect, it } from "vitest";
import { parseExtraction, normalizeTasks } from "@/lib/ai/extract";
import { resolveDueDate } from "@/lib/dates";
import { matchMember } from "@/lib/ai/match";
import { parseTranscript } from "@/lib/transcript";

const members = [
  { userId: "u1", name: "Priya Sharma", email: "priya@acme.test" },
  { userId: "u2", name: "Rahul Verma", email: "rahul@acme.test" },
  { userId: "u3", name: "Rahul Gupta", email: "rg@acme.test" },
];
// Meeting on Wednesday 2026-10-14
const meetingDate = new Date("2026-10-14T10:00:00Z");

const valid = {
  summary: "• a\n• b",
  decisions: [{ text: "Ship Friday", decided_by: "Priya", timestamp: 12 }],
  action_items: [
    { title: "Send deck", description: null, owner_name: "Priya", owner_email: "priya@acme.test", due_date: "2026-10-16", priority: "high", confidence: 0.92, source_quote: "I'll send the deck", timestamp: 30 },
    { title: "Fix retries", description: null, owner_name: "Rahul", owner_email: null, due_date: null, priority: "medium", confidence: 0.7, source_quote: null, timestamp: null },
  ],
  open_questions: ["Who owns legal?"],
  risks_or_blockers: [],
};

describe("parseExtraction", () => {
  it("accepts valid JSON (object or string)", () => {
    expect(parseExtraction(valid).action_items).toHaveLength(2);
    expect(parseExtraction(JSON.stringify(valid)).decisions[0].text).toBe("Ship Friday");
  });
  it("strips markdown fences", () => {
    expect(parseExtraction("```json\n" + JSON.stringify(valid) + "\n```").summary).toContain("•");
  });
  it("joins array summaries and clamps confidence / bad priority", () => {
    const r = parseExtraction({ ...valid, summary: ["x", "y"], action_items: [{ ...valid.action_items[0], confidence: 4, priority: "urgent" }] });
    expect(r.summary).toBe("• x\n• y");
    expect(r.action_items[0].confidence).toBe(1);
    expect(r.action_items[0].priority).toBe("medium");
  });
  it("defaults missing arrays", () => {
    const r = parseExtraction({ summary: "s" });
    expect(r.action_items).toEqual([]);
    expect(r.open_questions).toEqual([]);
  });
  it("rejects garbage", () => {
    expect(() => parseExtraction("not json")).toThrow();
    expect(() => parseExtraction({ nope: 1 })).toThrow();
    expect(() => parseExtraction({ summary: "s", action_items: [{ title: "" }] })).toThrow();
  });
});

describe("normalizeTasks", () => {
  const tasks = normalizeTasks(parseExtraction(valid), meetingDate, members);
  it("matches owner by email and keeps date", () => {
    expect(tasks[0].ownerId).toBe("u1");
    expect(tasks[0].due?.toISOString().slice(0, 10)).toBe("2026-10-16");
    expect(tasks[0].needsReview).toBe(false);
    expect(tasks[0].priority).toBe("HIGH");
  });
  it("flags ambiguous owner and missing deadline for review", () => {
    expect(tasks[1].ownerId).toBeNull(); // two Rahuls
    expect(tasks[1].due).toBeNull();
    expect(tasks[1].needsReview).toBe(true);
  });
});

describe("resolveDueDate", () => {
  it.each([
    ["Friday", "2026-10-16"],
    ["friday", "2026-10-16"],
    ["Wednesday", "2026-10-21"], // same weekday → next week
    ["tomorrow", "2026-10-15"],
    ["kal", "2026-10-15"],
    ["next week", "2026-10-19"],
    ["in 3 days", "2026-10-17"],
    ["shukravar", "2026-10-16"],
    ["2026-11-02T00:00:00Z", "2026-11-02"],
  ])("%s → %s", (input, out) => expect(resolveDueDate(input, meetingDate)).toBe(out));
  it("returns null for empty / unknown", () => {
    expect(resolveDueDate(null, meetingDate)).toBeNull();
    expect(resolveDueDate("whenever", meetingDate)).toBeNull();
  });
});

describe("matchMember", () => {
  it("matches by first name when unique", () => expect(matchMember("priya", null, members)?.userId).toBe("u1"));
  it("full name beats first-name ambiguity", () => expect(matchMember("Rahul Gupta", null, members)?.userId).toBe("u3"));
  it("returns null when ambiguous or unknown", () => {
    expect(matchMember("Rahul", null, members)).toBeNull();
    expect(matchMember("Zed", null, members)).toBeNull();
  });
});

describe("parseTranscript", () => {
  it("parses speaker lines, timestamps and continuation lines", () => {
    const s = parseTranscript("[00:10] Priya: Hello team\nstill talking\n01:05 Rahul: I'll do it\nAnita (02:00): Done?");
    expect(s).toHaveLength(3);
    expect(s[0]).toMatchObject({ speaker: "Priya", start: 10, text: "Hello team still talking" });
    expect(s[1]).toMatchObject({ speaker: "Rahul", start: 65 });
    expect(s[2]).toMatchObject({ speaker: "Anita", start: 120 });
  });
  it("handles Hindi text and unlabeled input", () => {
    expect(parseTranscript("प्रिया: मैं कल भेज दूंगी")[0].speaker).toBe("प्रिया");
    expect(parseTranscript("just some words")[0].speaker).toBe("Speaker 1");
  });
});

import { compactTranscript, buildPrompt, formatTranscript } from "@/lib/ai/extract";

describe("compactTranscript (token saving)", () => {
  const segs = [
    { speaker: "Priya", text: "Okay.", start: 0, end: 1 },
    { speaker: "Priya", text: "I'll send the deck by Friday.", start: 5, end: 8 },
    { speaker: "Priya", text: "Also the pricing page.", start: 9, end: 11 },
    { speaker: "Rahul", text: "yeah", start: 12, end: 13 },
    { speaker: "Rahul", text: "Haan, main kal bhej dunga.", start: 65, end: 68 },
  ];
  it("drops filler and merges same-speaker turns", () => {
    expect(compactTranscript(segs)).toBe("0:05 Priya: I'll send the deck by Friday. Also the pricing page.\n1:05 Rahul: Haan, main kal bhej dunga.");
  });
  it("is smaller than the verbose format", () => {
    expect(compactTranscript(segs).length).toBeLessThan(formatTranscript(segs).length);
  });
  it("keeps cue turns when over budget", () => {
    const many = Array.from({ length: 400 }, (_, i) => ({ speaker: i % 2 ? "A" : "B", text: i === 200 ? "I will ship the fix tomorrow" : "blah blah blah ".repeat(10), start: i, end: i + 1 }));
    const out = compactTranscript(many, 2000);
    expect(out.length).toBeLessThanOrEqual(2000);
    expect(out).toContain("I will ship the fix tomorrow");
  });
  it("keeps the prompt short", () => {
    expect(buildPrompt({ meetingTitle: "x", meetingDate: meetingDate, members }).length).toBeLessThan(1000); // raised from 900 when chapters were added (~20 tokens)
  });
});

import { resolveFromQuote } from "@/lib/dates";
describe("resolveFromQuote (code beats LLM date math)", () => {
  it("resolves a single day cue", () => {
    expect(resolveFromQuote("Haan, main dekh lunga, Thursday tak.", meetingDate)).toBe("2026-10-15");
    expect(resolveFromQuote("main kal tak bhej dunga", meetingDate)).toBe("2026-10-15");
  });
  it("abstains when ambiguous or absent", () => {
    expect(resolveFromQuote("Launch is Friday, I'll finish by Wednesday", meetingDate)).toBeNull();
    expect(resolveFromQuote("I'll do it soon", meetingDate)).toBeNull();
    expect(resolveFromQuote(null, meetingDate)).toBeNull();
  });
  it("overrides a wrong model date inside normalizeTasks", () => {
    const ex = parseExtraction({ summary: "s", action_items: [{ title: "Check webhooks", owner_name: "Rahul Verma", owner_email: "rahul@acme.test", due_date: "2026-10-16", priority: "high", confidence: 1, source_quote: "main dekh lunga, Thursday tak" }] });
    const t = normalizeTasks(ex, meetingDate, [{ userId: "u2", name: "Rahul Verma", email: "rahul@acme.test" }]);
    expect(t[0].due?.toISOString().slice(0, 10)).toBe("2026-10-15");
  });
});
