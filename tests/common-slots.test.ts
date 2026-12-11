import { describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/db", () => ({ db: {} }));
vi.mock("../src/lib/member-calendar", () => ({
  memberBusy: vi.fn(async (_ws: string, emails: string[]) =>
    Object.fromEntries(emails.map((e) => [e.toLowerCase(), e.startsWith("busy") ? [{ start: "2030-01-07T05:00:00Z", end: "2030-01-07T06:00:00Z" }] : []]))),
  memberTokenForUser: vi.fn(),
}));

import { findCommonSlots } from "../src/lib/calendar";
import { evaluateMeetingPolicy } from "../src/lib/gemini/policy";

// 2030-01-05 is a Saturday, 2030-01-07 a Monday. Policy is Mon-Fri, 09:00-19:00 Asia/Kolkata.
const from = new Date("2030-01-05T04:00:00Z");
const to = new Date("2030-01-08T16:00:00Z");

describe("common slots", () => {
  it("returns only slots that need no approval when given the meeting policy", async () => {
    const slots = await findCommonSlots("ws", ["a@x.com", "b@x.com"], 30, from, to, 10, (d) => evaluateMeetingPolicy(d, 30).length === 0);
    expect(slots.length).toBe(10);
    for (const s of slots) expect(evaluateMeetingPolicy(new Date(s.start), 30)).toEqual([]);
    expect(slots.some((s) => new Date(s.start).getUTCDay() === 6)).toBe(false); // nothing on Saturday
  });

  it("skips a time when any one person is busy", async () => {
    const slots = await findCommonSlots("ws", ["a@x.com", "busy@x.com"], 30, from, to, 200, (d) => evaluateMeetingPolicy(d, 30).length === 0);
    const clash = slots.filter((s) => new Date(s.start) < new Date("2030-01-07T06:00:00Z") && new Date(s.end) > new Date("2030-01-07T05:00:00Z"));
    expect(clash).toEqual([]);
    expect(slots.length).toBeGreaterThan(0);
  });

  it("still returns raw slots when no filter is given", async () => {
    const slots = await findCommonSlots("ws", ["a@x.com"], 30, from, to, 3);
    expect(slots.length).toBe(3);
  });
});
