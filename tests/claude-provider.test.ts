import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const claudeChat = vi.fn();
const sarvamChat = vi.fn();
vi.mock("../src/lib/ai/claude", () => ({ claudeKey: () => process.env.ANTHROPIC_API_KEY, claudeModel: () => "claude-opus-5-5", claudeChat: (...a: unknown[]) => claudeChat(...a) }));
vi.mock("../src/lib/sarvam", () => ({ sarvamKey: () => process.env.SARVAM_API_KEY, sarvamChat: (...a: unknown[]) => sarvamChat(...a), sarvamTranscribe: vi.fn() }));

import { extractFromTranscript } from "../src/lib/ai/extract";
import { chatComplete } from "../src/lib/ai/chat";

const opts = { meetingTitle: "Sync", meetingDate: new Date("2026-10-22"), members: [], segments: [{ speaker: "Priya", text: "I'll finalize pricing by Friday.", start: 0, end: 4 }] };
const good = JSON.stringify({ executive_summary: "Pricing owner agreed.", summary: "• Pricing by Friday", key_points: ["Pricing"], decisions: [], action_items: [{ title: "Finalize pricing", priority: "high", confidence: 0.9 }], open_questions: [], risks_or_blockers: [] });
const env = process.env as Record<string, string | undefined>;

beforeEach(() => { claudeChat.mockReset(); sarvamChat.mockReset(); delete env.AI_PROVIDER; });
afterEach(() => { delete env.ANTHROPIC_API_KEY; delete env.SARVAM_API_KEY; });

describe("Claude is primary, Sarvam is the fallback", () => {
  it("extracts with Claude when its key is set", async () => {
    env.ANTHROPIC_API_KEY = "a"; env.SARVAM_API_KEY = "s";
    claudeChat.mockResolvedValue({ text: good, tokens: 321, stop: "end_turn" });
    const r = await extractFromTranscript(opts);
    expect(r.model).toBe("claude-opus-5-5");
    expect(r.extraction.action_items[0].title).toBe("Finalize pricing");
    expect(r.extraction.executive_summary).toBe("Pricing owner agreed.");
    expect(sarvamChat).not.toHaveBeenCalled();
  });
  it("retries once when Claude's reply is not valid JSON", async () => {
    env.ANTHROPIC_API_KEY = "a";
    claudeChat.mockResolvedValueOnce({ text: "Sure! here you go", tokens: 10, stop: "end_turn" }).mockResolvedValueOnce({ text: good, tokens: 20, stop: "end_turn" });
    const r = await extractFromTranscript(opts);
    expect(claudeChat).toHaveBeenCalledTimes(2);
    expect(r.tokens).toBe(30);
  });
  it("falls back to Sarvam when Claude fails or refuses, if Sarvam is configured", async () => {
    env.ANTHROPIC_API_KEY = "a"; env.SARVAM_API_KEY = "s";
    claudeChat.mockResolvedValue({ text: "", tokens: 5, stop: "refusal" });
    sarvamChat.mockResolvedValue({ text: good, tokens: 99, finish: "stop" });
    const r = await extractFromTranscript(opts);
    expect(r.model).toBe("sarvam-105b");
    expect(sarvamChat).toHaveBeenCalled();
  });
  it("does not fall back when Claude is forced", async () => {
    env.ANTHROPIC_API_KEY = "a"; env.SARVAM_API_KEY = "s"; env.AI_PROVIDER = "claude";
    claudeChat.mockRejectedValue(new Error("overloaded"));
    await expect(extractFromTranscript(opts)).rejects.toThrow(/overloaded/);
  });
  it("chat answers use Claude, then Sarvam without JSON mode", async () => {
    env.ANTHROPIC_API_KEY = "a"; env.SARVAM_API_KEY = "s";
    claudeChat.mockResolvedValue({ text: "Priya owns pricing [1].", tokens: 50, stop: "end_turn" });
    expect((await chatComplete([{ role: "user", content: "who?" }]))?.text).toContain("Priya");
    claudeChat.mockRejectedValue(new Error("down"));
    sarvamChat.mockResolvedValue({ text: "Priya.", tokens: 5 });
    expect((await chatComplete([{ role: "user", content: "who?" }]))?.text).toBe("Priya.");
    expect(sarvamChat.mock.calls.at(-1)?.[1]).toMatchObject({ json: false });
  });
});
