import { describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/db", () => ({ db: {} }));
vi.mock("../src/lib/ask", () => ({}));
vi.mock("../src/lib/knowledge", () => ({}));
vi.mock("../src/lib/ai/gemini", () => ({}));
vi.mock("../src/lib/calendar", () => ({}));
vi.mock("../src/lib/bot", () => ({}));
vi.mock("../src/lib/full-notes", () => ({}));
vi.mock("../src/lib/comms/email", () => ({}));
vi.mock("../src/lib/comms/slack", () => ({}));
vi.mock("../src/lib/notify-inbox", () => ({}));
vi.mock("../src/lib/service", () => ({}));
vi.mock("../src/lib/audit", () => ({}));

const { buildLiveConfig, liveSystemInstruction, DEFAULT_TIME_ZONE } = await import("../src/lib/gemini/live-config");

describe("gemini live config", () => {
  const cfg = buildLiveConfig(new Date("2030-03-04T05:30:00Z"));

  it("asks for audio, transcripts of both sides, and every tool", () => {
    expect(cfg.responseModalities).toEqual(["AUDIO"]);
    expect(cfg.inputAudioTranscription).toEqual({});
    expect(cfg.outputAudioTranscription).toEqual({});
    expect((cfg.tools as any)?.[0].functionDeclarations.map((d: any) => d.name)).toContain("undo_last_action");
  });

  it("tunes speech detection for noisy rooms without making interruptions impossible", () => {
    const a = cfg.realtimeInputConfig?.automaticActivityDetection;
    expect(a?.startOfSpeechSensitivity).toBe("START_SENSITIVITY_LOW");
    expect(a?.endOfSpeechSensitivity).toBe("END_SENSITIVITY_LOW");
    expect(a?.silenceDurationMs).toBeLessThanOrEqual(800);
  });

  it("tells the model how to handle mixed-language, unclear and corrected speech", () => {
    const t = liveSystemInstruction(new Date("2030-03-04T05:30:00Z"));
    expect(t).toMatch(/Hinglish/);
    expect(t).toMatch(/Never guess/);
    expect(t).toMatch(/letter by letter/);
    expect(t).toMatch(/corrects themselves/);
    expect(t).toMatch(/confirmationToken/); // the safety rules are still there
  });

  it("gives the model today's date in the default zone so 'kal' and 'parso' resolve", () => {
    const t = liveSystemInstruction(new Date("2030-03-04T05:30:00Z"));
    expect(t).toContain(DEFAULT_TIME_ZONE);
    expect(t).toContain("2030-03-04T05:30:00.000Z");
    expect(t).toMatch(/Monday, 4 March 2030/);
  });

  it("survives JSON, which is how it reaches the browser", () => {
    expect(JSON.parse(JSON.stringify(cfg)).realtimeInputConfig.automaticActivityDetection.startOfSpeechSensitivity).toBe("START_SENSITIVITY_LOW");
  });
});
