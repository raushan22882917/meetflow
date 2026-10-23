import { describe, expect, it, vi } from "vitest";
import { sarvamChat, sarvamToSegments, sarvamTranscribe } from "@/lib/sarvam";
import { aiProvider } from "@/lib/ai/extract";
import { sttProvider } from "@/lib/stt";

process.env.SARVAM_API_KEY = "test-key";

type Rec = { url: string; init: RequestInit };
function router(routes: Record<string, (init: RequestInit) => unknown>) {
  const calls: Rec[] = [];
  const f = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) return new Response("no route", { status: 404 });
    const out = routes[key](init);
    return out instanceof Response ? out : new Response(JSON.stringify(out), { status: 200 });
  });
  return { f: f as unknown as typeof fetch, calls };
}

describe("sarvam STT batch flow", () => {
  const out = { diarized_transcript: { entries: [{ transcript: "Main kal bhej dunga.", start_time_seconds: 1.5, end_time_seconds: 4, speaker_id: "0" }, { transcript: " Theek hai. ", start_time_seconds: 4.2, end_time_seconds: 5, speaker_id: "1" }] } };
  it("creates, uploads, starts, polls, downloads and maps speakers", async () => {
    let polls = 0;
    const { f, calls } = router({
      "/speech-to-text/job/v1/upload-files": () => ({ upload_urls: { "meeting.mp3": { file_url: "https://blob.test/up?sig=1" } } }),
      "blob.test/up": () => new Response(null, { status: 201 }),
      "/start": () => ({ job_state: "Accepted" }),
      "/status": () => ({ job_state: ++polls < 2 ? "Running" : "Completed", job_details: [{ inputs: [{ file_name: "meeting.mp3" }], outputs: [{ file_name: "0.json" }], state: "Success" }] }),
      "/download-files": () => ({ download_urls: { "0.json": { file_url: "https://blob.test/down?sig=2" } } }),
      "blob.test/down": () => out,
      "/speech-to-text/job/v1": () => ({ job_id: "job-1" }), // must be last: prefix of the others
    });
    const segs = await sarvamTranscribe(new Uint8Array([1, 2, 3]), "meeting.mp3", { f, pollMs: 1 });
    expect(segs).toEqual([{ speaker: "Speaker 1", text: "Main kal bhej dunga.", start: 1.5, end: 4 }, { speaker: "Speaker 2", text: "Theek hai.", start: 4.2, end: 5 }]);
    const create = calls.find((c) => c.url.endsWith("/speech-to-text/job/v1"))!;
    expect((create.init.headers as Record<string, string>)["api-subscription-key"]).toBe("test-key");
    expect(JSON.parse(create.init.body as string).job_parameters).toMatchObject({ with_diarization: true, language_code: "unknown", with_timestamps: true });
    const put = calls.find((c) => c.url.includes("blob.test/up"))!;
    expect(put.init.method).toBe("PUT");
    expect((put.init.headers as Record<string, string>)["x-ms-blob-type"]).toBe("BlockBlob");
    expect(polls).toBe(2);
  });
  it("surfaces failed jobs with Sarvam's message", async () => {
    const { f } = router({
      "/upload-files": () => ({ upload_urls: { "meeting.mp3": { file_url: "https://blob.test/up" } } }),
      "blob.test/up": () => new Response(null, { status: 201 }),
      "/start": () => ({}),
      "/status": () => ({ job_state: "Failed", job_details: [{ error_message: "unsupported codec", outputs: [] }] }),
      "/speech-to-text/job/v1": () => ({ job_id: "j" }),
    });
    await expect(sarvamTranscribe(new Uint8Array([1]), "meeting.mp3", { f, pollMs: 1 })).rejects.toThrow(/unsupported codec/);
  });
  it("falls back from diarized entries to chunks to plain transcript", () => {
    expect(sarvamToSegments({ timestamps: { chunks: ["a", "b"], start_time_seconds: [0, 2], end_time_seconds: [2, 3] } })).toHaveLength(2);
    expect(sarvamToSegments({ transcript: "hello" })).toEqual([{ speaker: "Speaker", text: "hello", start: 0, end: 0 }]);
    expect(sarvamToSegments({})).toEqual([]);
  });
});

describe("sarvam chat", () => {
  it("disables reasoning by default, uses /v1, strips <think> blocks, reports usage", async () => {
    const { f, calls } = router({ "/v1/chat/completions": () => ({ choices: [{ message: { content: '<think>hmm</think>{"a":1}' }, finish_reason: "stop" }], usage: { total_tokens: 321 } }) });
    const r = await sarvamChat([{ role: "user", content: "x" }], { f });
    expect(r).toEqual({ text: '{"a":1}', tokens: 321, finish: "stop" });
    const body = JSON.parse(calls[0].init.body as string);
    expect(body).toMatchObject({ model: "sarvam-105b", reasoning_effort: null, response_format: { type: "json_object" }, temperature: 0 });
  });
  it("throws a readable error on API failure", async () => {
    const { f } = router({ "/v1/chat": () => new Response('{"error":{"message":"bad"}}', { status: 400 }) });
    await expect(sarvamChat([{ role: "user", content: "x" }], { f })).rejects.toThrow(/400/);
  });
});

describe("provider selection", () => {
  const env = process.env as Record<string, string | undefined>;
  const set = (o: Record<string, string | undefined>) => { for (const k of ["ANTHROPIC_API_KEY", "SARVAM_API_KEY", "AI_PROVIDER"]) { if (o[k] === undefined) delete env[k]; else env[k] = o[k]; } };
  it("AI: Claude preferred, Sarvam when alone or forced; nothing else is ever used", () => {
    set({}); expect(aiProvider()).toBeNull();
    set({ SARVAM_API_KEY: "s" }); expect(aiProvider()).toBe("sarvam");
    set({ ANTHROPIC_API_KEY: "a" }); expect(aiProvider()).toBe("claude");
    set({ SARVAM_API_KEY: "s", ANTHROPIC_API_KEY: "a" }); expect(aiProvider()).toBe("claude");
    set({ SARVAM_API_KEY: "s", ANTHROPIC_API_KEY: "a", AI_PROVIDER: "sarvam" }); expect(aiProvider()).toBe("sarvam");
    set({ ANTHROPIC_API_KEY: "a", AI_PROVIDER: "sarvam" }); expect(aiProvider()).toBe("claude"); // forced provider has no key: use the one that does
    set({ SARVAM_API_KEY: "s", AI_PROVIDER: "openai" }); expect(aiProvider()).toBe("sarvam"); // unknown providers are ignored
  });
  it("STT: Sarvam only", () => {
    set({}); expect(sttProvider()).toBeNull();
    set({ SARVAM_API_KEY: "s" }); expect(sttProvider()).toBe("sarvam");
    set({ SARVAM_API_KEY: "test-key" });
  });
});
