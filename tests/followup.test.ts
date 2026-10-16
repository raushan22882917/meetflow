import { describe, expect, it } from "vitest";
import { createHmac } from "crypto";
import { canMessageNow, dueReminders, inQuietHours, localParts } from "@/lib/followup";
import { parseSettings } from "@/lib/settings";
import { parseReply, verifyTwilio } from "@/lib/comms/whatsapp";
import { recallToSegments, verifyRecall } from "@/lib/bot/recall";
import { findMeetingUrl } from "@/lib/calendar";
import { verifyRazorpay } from "@/lib/billing";
import { verifySlackSignature } from "@/lib/comms/slack";
import { readAction, actionUrl } from "@/lib/comms/actions";

const s = parseSettings({});
const task = (over: object = {}) => ({ due: new Date("2026-10-16T12:00:00Z"), status: "TODO" as const, snoozedUntil: null, ...over });

describe("time helpers", () => {
  it("computes local date/minutes in a time zone", () => {
    const p = localParts(new Date("2026-10-16T20:00:00Z"), "Asia/Kolkata"); // 01:30 next day IST
    expect(p.date).toBe("2026-10-17");
    expect(p.minutes).toBe(90);
  });
  it("quiet hours wrap past midnight", () => {
    expect(inQuietHours(new Date("2026-10-16T22:00:00Z"), "UTC", s)).toBe(true); // 21:00–08:00
    expect(inQuietHours(new Date("2026-10-16T03:00:00Z"), "UTC", s)).toBe(true);
    expect(inQuietHours(new Date("2026-10-16T12:00:00Z"), "UTC", s)).toBe(false);
  });
  it("respects working days and hours per time zone", () => {
    expect(canMessageNow(new Date("2026-10-16T10:00:00Z"), "UTC", s)).toBe(true); // Fri 10:00
    expect(canMessageNow(new Date("2026-10-17T10:00:00Z"), "UTC", s)).toBe(false); // Saturday
    expect(canMessageNow(new Date("2026-10-16T10:00:00Z"), "Asia/Kolkata", s)).toBe(true); // 15:30 IST
    expect(canMessageNow(new Date("2026-10-16T01:00:00Z"), "Asia/Kolkata", s)).toBe(false); // 06:30 IST
  });
});

describe("dueReminders", () => {
  const kinds = (now: string, over?: object) => dueReminders(task(over), s, new Date(now), "UTC").map((d) => d.kind);
  it("24h before due (previous calendar day)", () => expect(kinds("2026-10-15T13:00:00Z")).toEqual(["BEFORE_DUE"]));
  it("nothing earlier than the window", () => expect(kinds("2026-10-15T09:00:00Z")).toEqual([]));
  it("on the due date", () => expect(kinds("2026-10-16T09:00:00Z")).toEqual(["DUE_TODAY"]));
  it("overdue nudge the next day", () => expect(kinds("2026-10-17T09:00:00Z")).toContain("OVERDUE_NUDGE"));
  it("escalates after 48h overdue", () => expect(kinds("2026-10-18T13:00:00Z")).toEqual(expect.arrayContaining(["OVERDUE_NUDGE", "ESCALATION"])));
  it("escalation key is deterministic (dedup)", () => {
    const a = dueReminders(task(), s, new Date("2026-10-18T13:00:00Z"), "UTC").find((d) => d.kind === "ESCALATION")!;
    const b = dueReminders(task(), s, new Date("2026-10-19T13:00:00Z"), "UTC").find((d) => d.kind === "ESCALATION")!;
    expect(a.key.getTime()).toBe(b.key.getTime());
  });
  it("stops when done / snoozed / no deadline", () => {
    expect(kinds("2026-10-17T09:00:00Z", { status: "DONE" })).toEqual([]);
    expect(kinds("2026-10-17T09:00:00Z", { snoozedUntil: new Date("2026-10-18T00:00:00Z") })).toEqual([]);
    expect(kinds("2026-10-17T09:00:00Z", { due: null })).toEqual([]);
  });
});

describe("whatsapp replies", () => {
  it.each([["1", "done"], ["Done", "done"], ["ho gaya", "done"], ["2", "snooze"], ["snooze please", "snooze"], ["3", "help"], ["need help", "help"], ["hello", null]])("%s → %s", (t, r) => expect(parseReply(t)).toBe(r));
  it("button text wins", () => expect(parseReply("", "✅ Done")).toBe("done"));
  it("verifies Twilio signatures", () => {
    const params = { From: "whatsapp:+91999", Body: "1" };
    const sig = createHmac("sha1", "tok").update("https://x.test/hook" + "Body1" + "Fromwhatsapp:+91999").digest("base64");
    expect(verifyTwilio("https://x.test/hook", params, sig, "tok")).toBe(true);
    expect(verifyTwilio("https://x.test/hook", params, "nope", "tok")).toBe(false);
  });
});

describe("recall + calendar", () => {
  it("converts Recall transcript parts to segments", () => {
    const segs = recallToSegments([
      { participant: { name: "Priya" }, words: [{ text: "Hello", start_timestamp: { relative: 1.5 }, end_timestamp: { relative: 2 } }, { text: "team", start_timestamp: { relative: 2 }, end_timestamp: { relative: 2.6 } }] },
      { participant: { name: null }, words: [] },
      { participant: {}, words: [{ text: "ok", start_timestamp: { relative: 5 }, end_timestamp: { relative: 5.4 } }] },
    ]);
    expect(segs).toEqual([{ speaker: "Priya", text: "Hello team", start: 1.5, end: 2.6 }, { speaker: "Unknown speaker", text: "ok", start: 5, end: 5.4 }]);
  });
  it("verifies Svix-style webhook signatures", () => {
    const secret = "whsec_" + Buffer.from("k".repeat(24)).toString("base64");
    const body = "{}", id = "msg_1", ts = String(Math.floor(Date.now() / 1000));
    const sig = "v1," + createHmac("sha256", Buffer.from("k".repeat(24))).update(`${id}.${ts}.${body}`).digest("base64");
    expect(verifyRecall(body, { id, ts, sig }, secret)).toBe(true);
    expect(verifyRecall(body, { id, ts, sig: "v1,AAAA" }, secret)).toBe(false);
    expect(verifyRecall(body, { id, ts: "1", sig }, secret)).toBe(false); // stale
  });
  it("finds meeting URLs in free text", () => {
    expect(findMeetingUrl("Join: https://us02web.zoom.us/j/123?pwd=abc now")).toContain("zoom.us/j/123");
    expect(findMeetingUrl("lunch", null)).toBeNull();
  });
});

describe("signatures + action links", () => {
  it("razorpay", () => {
    const raw = '{"event":"x"}';
    expect(verifyRazorpay(raw, createHmac("sha256", "s").update(raw).digest("hex"), "s")).toBe(true);
    expect(verifyRazorpay(raw, "0".repeat(64), "s")).toBe(false);
  });
  it("slack", () => {
    const ts = String(Math.floor(Date.now() / 1000)), body = "payload=x";
    const sig = "v0=" + createHmac("sha256", "sec").update(`v0:${ts}:${body}`).digest("hex");
    expect(verifySlackSignature(body, ts, sig, "sec")).toBe(true);
    expect(verifySlackSignature(body, ts, sig.slice(0, -1) + (sig.endsWith("0") ? "1" : "0"), "sec")).toBe(false);
  });
  it("action links round-trip and reject tampering", () => {
    process.env.APP_URL = "http://x.test";
    const token = actionUrl("task1", "done").split("/api/t/")[1];
    expect(readAction(token)).toMatchObject({ t: "task1", a: "done" });
    expect(readAction(token.slice(0, -3) + "abc")).toBeNull();
  });
});
