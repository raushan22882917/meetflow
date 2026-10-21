import { describe, expect, it } from "vitest";
import { isAlone, parseParticipantCount, detectPlatform, meetingUrlFor, teamsLauncherUrl, zoomWebClientUrl } from "../worker/src/platform";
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
