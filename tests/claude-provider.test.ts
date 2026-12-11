import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const geminiChat = vi.fn();
vi.mock("../src/lib/ai/gemini", () => ({
  geminiKey: () => process.env.GEMINI_API_KEY?.trim() || "",
  geminiModel: () => process.env.GEMINI_MODEL || "gemini-2.5-flash",
  geminiChat: (...a: unknown[]) => geminiChat(...a),
  geminiTranscribe: vi.fn(),
  geminiEmbed: vi.fn(),
  cosineSimilarity: vi.fn(),
  recordGeminiUsage: vi.fn(),
}));

import { extractFromTranscript } from "../src/lib/ai/extract";
import { chatComplete } from "../src/lib/ai/chat";

const opts = { meetingTitle: "Sync", meetingDate: new Date("2026-10-22"), members: [], segments: [{ speaker: "Priya", text: "I'll finalize pricing by Friday.", start: 0, end: 4 }] };
const good = JSON.stringify({ executive_summary: "Pricing owner agreed.", summary: "• Pricing by Friday", key_points: ["Pricing"], decisions: [], action_items: [{ title: "Finalize pricing", priority: "high", confidence: 0.9 }], open_questions: [], risks_or_blockers: [] });
const env = process.env as Record<string, string | undefined>;

beforeEach(() => { geminiChat.mockReset(); });
afterEach(() => { delete env.GEMINI_API_KEY; });

describe("Google Gemini is the primary AI provider", () => {
  it("extracts with Gemini when GEMINI_API_KEY is set", async () => {
    env.GEMINI_API_KEY = "g";
    geminiChat.mockResolvedValue({ text: good, inputTokens: 200, outputTokens: 121, tokens: 321, model: "gemini-2.5-flash", finish: "stop" });
    const r = await extractFromTranscript(opts);
    expect(r.model).toBe("gemini-2.5-flash");
    expect(r.extraction.action_items[0].title).toBe("Finalize pricing");
    expect(r.extraction.executive_summary).toBe("Pricing owner agreed.");
  });
  it("retries once when Gemini reply is not valid JSON", async () => {
    env.GEMINI_API_KEY = "g";
    geminiChat
      .mockResolvedValueOnce({ text: "Sure! here you go", inputTokens: 5, outputTokens: 5, tokens: 10, model: "gemini-2.5-flash", finish: "stop" })
      .mockResolvedValueOnce({ text: good, inputTokens: 10, outputTokens: 10, tokens: 20, model: "gemini-2.5-flash", finish: "stop" });
    const r = await extractFromTranscript(opts);
    expect(geminiChat).toHaveBeenCalledTimes(2);
    expect(r.tokens).toBe(30);
  });
  it("falls back to heuristic extraction when GEMINI_API_KEY is missing", async () => {
    delete env.GEMINI_API_KEY;
    const r = await extractFromTranscript(opts);
    expect(r.model).toBe("heuristic");
    expect(r.tokens).toBe(0);
  });
  it("chat answers use Gemini", async () => {
    env.GEMINI_API_KEY = "g";
    geminiChat.mockResolvedValue({ text: "Priya owns pricing [1].", inputTokens: 30, outputTokens: 20, tokens: 50, model: "gemini-2.5-flash", finish: "stop" });
    expect((await chatComplete([{ role: "user", content: "who?" }]))?.text).toContain("Priya");
  });
});
