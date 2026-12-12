import { describe, expect, it, vi } from "vitest";
import { rateFromMime, synthesizeSpeech } from "../src/lib/tts";

describe("tts", () => {
  it("reads the sample rate from the mime type", () => {
    expect(rateFromMime("audio/L16;codec=pcm;rate=24000")).toBe(24000);
    expect(rateFromMime("audio/L16;rate=16000")).toBe(16000);
    expect(rateFromMime(undefined)).toBe(24000);
  });

  it("returns the audio the service sends back, and sends the key in a header not the URL", async () => {
    process.env.GEMINI_API_KEY = "k";
    const f = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: "AAAA", mimeType: "audio/L16;codec=pcm;rate=24000" } }] } }] }), { status: 200 })) as unknown as typeof fetch;
    const s = await synthesizeSpeech("hello", f);
    expect(s).toEqual({ audioB64: "AAAA", rate: 24000 });
    const [url, init] = (f as any).mock.calls[0];
    expect(String(url)).not.toContain("key=");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
  });

  it("fails clearly when the service errors or returns nothing", async () => {
    process.env.GEMINI_API_KEY = "k";
    await expect(synthesizeSpeech("hi", (async () => new Response("no", { status: 500 })) as unknown as typeof fetch)).rejects.toThrow(/Speech service failed/);
    await expect(synthesizeSpeech("hi", (async () => new Response(JSON.stringify({ candidates: [] }), { status: 200 })) as unknown as typeof fetch)).rejects.toThrow(/no audio/);
  });
});
