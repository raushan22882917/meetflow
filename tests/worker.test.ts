import { describe, expect, it } from "vitest";
import { humanLetBotIn, peopleLeaveReason, isAlone, parseParticipantCount, detectPlatform, meetingUrlFor, teamsLauncherUrl, zoomWebClientUrl } from "../worker/src/platform";
import { botProvider, assertWorker } from "@/lib/bot";

describe("worker platform helpers", () => {
  it.each([
    ["https://meet.google.com/abc-defg-hij", "meet"],
    ["https://us02web.zoom.us/j/81234567890?pwd=xyz", "zoom"],
    ["https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0?context=%7b%7d", "teams"],
    ["https://teams.live.com/meet/9876543210", "teams"],
    ["https://evil.com/meet.google.com", null],
    ["https://meet.google.com.evil.com/x", null],
    ["not a url", null],
  ])("%s → %s", (u, p) => expect(detectPlatform(u)).toBe(p));
  it("rewrites Zoom links to the browser client, keeping the passcode", () => {
    expect(zoomWebClientUrl("https://us02web.zoom.us/j/81234567890?pwd=xyz&uname=a")).toBe("https://app.zoom.us/wc/81234567890/join?pwd=xyz");
    expect(zoomWebClientUrl("https://zoom.us/j/12345678901")).toBe("https://app.zoom.us/wc/12345678901/join");
    expect(meetingUrlFor("meet", "https://meet.google.com/a-b-c")).toBe("https://meet.google.com/a-b-c");
  });
  it("marks Teams links anonymous", () => expect(new URL(teamsLauncherUrl("https://teams.microsoft.com/l/meetup-join/x")).searchParams.get("anon")).toBe("true"));
});

describe("bot provider selection", () => {
  const env = process.env as Record<string, string | undefined>;
  const set = (o: Record<string, string | undefined>) => { for (const k of ["RECALL_API_KEY", "WORKER_SECRET", "BOT_PROVIDER"]) { if (o[k] === undefined) delete env[k]; else env[k] = o[k]; } };
  it("prefers recall when configured, else self, else none", () => {
    set({}); expect(botProvider()).toBeNull();
    set({ WORKER_SECRET: "s" }); expect(botProvider()).toBe("self");
    set({ RECALL_API_KEY: "r", WORKER_SECRET: "s" }); expect(botProvider()).toBe("recall");
    set({ RECALL_API_KEY: "r", WORKER_SECRET: "s", BOT_PROVIDER: "self" }); expect(botProvider()).toBe("self");
    set({});
  });
  it("authenticates the worker token in constant time", () => {
    env.WORKER_SECRET = "sekrit";
    expect(() => assertWorker(new Request("http://x", { headers: { authorization: "Bearer sekrit" } }))).not.toThrow();
    expect(() => assertWorker(new Request("http://x", { headers: { authorization: "Bearer wrong!" } }))).toThrow();
    expect(() => assertWorker(new Request("http://x"))).toThrow();
    delete env.WORKER_SECRET;
    expect(() => assertWorker(new Request("http://x", { headers: { authorization: "Bearer " } }))).toThrow();
  });
});

describe("participant count", () => {
  it.each([
    ["Show everyone (3)", 3],
    ["People 1", 1],
    ["open the participants list pane, 12 participants", 12],
    ["Participants 2", 2],
  ])("parses %s", (t, n) => expect(parseParticipantCount(t)).toBe(n));
  it("returns null when no number is shown", () => {
    expect(parseParticipantCount("Show everyone")).toBeNull();
    expect(parseParticipantCount(null)).toBeNull();
  });
  it("is alone only when the bot is the sole participant", () => {
    expect(isAlone(1)).toBe(true);
    expect(isAlone(0)).toBe(true);
    expect(isAlone(2)).toBe(false);
    expect(isAlone(null)).toBe(false);
  });
});

describe("bot waits for people", () => {
  const base = { aloneMs: 60_000, waitMs: 20 * 60_000 };
  it("keeps waiting in an empty meeting until the wait time is over, then gives up", () => {
    expect(peopleLeaveReason({ ...base, state: "alone", othersSeen: false, aloneForMs: 300_000, waitedMs: 5 * 60_000 })).toBeNull(); // 5 min in: still waiting
    expect(peopleLeaveReason({ ...base, state: "alone", othersSeen: false, aloneForMs: 0, waitedMs: 20 * 60_000 })).toBe("nobody-joined");
  });
  it("leaves 60 seconds after everyone has left, but only once somebody was there", () => {
    expect(peopleLeaveReason({ ...base, state: "alone", othersSeen: true, aloneForMs: 30_000, waitedMs: 600_000 })).toBeNull();
    expect(peopleLeaveReason({ ...base, state: "alone", othersSeen: true, aloneForMs: 61_000, waitedMs: 600_000 })).toBe("everyone-left");
  });
  it("never leaves on this rule while people are present or the head-count is unknown", () => {
    expect(peopleLeaveReason({ ...base, state: "others", othersSeen: true, aloneForMs: 0, waitedMs: 9e9 })).toBeNull();
    expect(peopleLeaveReason({ ...base, state: "unknown", othersSeen: false, aloneForMs: 9e9, waitedMs: 9e9 })).toBeNull();
  });
});

describe("who let the bot in", () => {
  it("a lobby wait means a person was in the call; an instant entry (invited guest) does not", () => {
    expect(humanLetBotIn(137_000)).toBe(true);
    expect(humanLetBotIn(1_200)).toBe(false);
  });
  it("so if that person leaves right away the bot leaves 60s later instead of waiting 20 minutes", () => {
    const o = { state: "alone" as const, aloneForMs: 61_000, waitedMs: 70_000, aloneMs: 60_000, waitMs: 20 * 60_000 };
    expect(peopleLeaveReason({ ...o, othersSeen: humanLetBotIn(137_000) })).toBe("everyone-left");
    expect(peopleLeaveReason({ ...o, othersSeen: humanLetBotIn(1_200) })).toBeNull();
  });
});
