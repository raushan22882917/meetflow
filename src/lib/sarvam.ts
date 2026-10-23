import type { Segment } from "./ai/extract";
import { HttpError } from "./rbac";

/**
 * Sarvam AI (api.sarvam.ai): Indic-first speech-to-text and chat.
 *  - STT uses the Batch API (the only one with speaker diarization): create job → upload → start → poll → download.
 *  - Auth header: `api-subscription-key`.
 */
const BASE = "https://api.sarvam.ai";

export const sarvamKey = () => process.env.SARVAM_API_KEY;
const need = () => {
  const k = sarvamKey();
  if (!k) throw new HttpError(501, "Sarvam not configured: set SARVAM_API_KEY in .env");
  return k;
};

async function call<T = any>(f: typeof fetch, path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const r = await f(`${BASE}${path}`, {
    method,
    headers: { "api-subscription-key": need(), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Sarvam ${method} ${path} → ${r.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

type DiarizedEntry = { transcript: string; start_time_seconds: number; end_time_seconds: number; speaker_id: string };

/** Sarvam batch output JSON → speaker segments. Falls back to timestamped chunks, then to one plain segment. */
export function sarvamToSegments(out: any): Segment[] {
  const entries: DiarizedEntry[] = out?.diarized_transcript?.entries ?? [];
  if (entries.length)
    return entries.map((e) => ({ speaker: `Speaker ${Number(e.speaker_id) + 1 || e.speaker_id}`, text: String(e.transcript).trim(), start: e.start_time_seconds ?? 0, end: e.end_time_seconds ?? 0 })).filter((s) => s.text);
  const t = out?.timestamps;
  if (t?.chunks?.length)
    return t.chunks.map((c: string, i: number) => ({ speaker: "Speaker", text: String(c).trim(), start: t.start_time_seconds?.[i] ?? 0, end: t.end_time_seconds?.[i] ?? 0 })).filter((s: Segment) => s.text);
  return out?.transcript ? [{ speaker: "Speaker", text: String(out.transcript).trim(), start: 0, end: 0 }] : [];
}

export type SarvamSttOpts = { f?: typeof fetch; pollMs?: number; timeoutMs?: number; contentType?: string };

/** Batch transcription with diarization. Auto-detects language (Hindi, Hinglish, English and 20+ more). */
export async function sarvamTranscribe(audio: Uint8Array, filename: string, o: SarvamSttOpts = {}): Promise<Segment[]> {
  const f = o.f ?? fetch;
  const job = await call(f, "/speech-to-text/job/v1", {
    job_parameters: {
      model: process.env.SARVAM_STT_MODEL || "saaras:v4",
      mode: process.env.SARVAM_STT_MODE || "transcribe", // "codemix" keeps English words in Latin script for Hinglish
      language_code: process.env.SARVAM_STT_LANGUAGE || "unknown",
      with_timestamps: true,
      with_diarization: true,
    },
  });
  const jobId: string = job.job_id;
  const up = await call(f, "/speech-to-text/job/v1/upload-files", { job_id: jobId, files: [filename] });
  const url: string | undefined = up.upload_urls?.[filename]?.file_url;
  if (!url) throw new Error("Sarvam did not return an upload URL");
  const put = await f(url, { method: "PUT", headers: { "x-ms-blob-type": "BlockBlob", "content-type": o.contentType ?? "audio/mpeg" }, body: audio as BodyInit });
  if (!put.ok) throw new Error(`Sarvam upload failed: ${put.status}`);
  await call(f, `/speech-to-text/job/v1/${jobId}/start`, {});

  const deadline = Date.now() + (o.timeoutMs ?? 10 * 60_000);
  let status: any;
  for (;;) {
    status = await call(f, `/speech-to-text/job/v1/${jobId}/status`);
    if (status.job_state === "Completed" || status.job_state === "Failed") break;
    if (Date.now() > deadline) throw new Error("Sarvam transcription timed out");
    await new Promise((r) => setTimeout(r, o.pollMs ?? 4000));
  }
  const detail = status.job_details?.[0];
  const outName: string | undefined = detail?.outputs?.[0]?.file_name;
  if (status.job_state === "Failed" || !outName) throw new Error(`Sarvam transcription failed: ${detail?.error_message ?? status.error_message ?? "no output"}`);
  const dl = await call(f, "/speech-to-text/job/v1/download-files", { job_id: jobId, files: [outName] });
  const outUrl: string | undefined = dl.download_urls?.[outName]?.file_url;
  if (!outUrl) throw new Error("Sarvam did not return a download URL");
  const res = await f(outUrl);
  if (!res.ok) throw new Error(`Sarvam download failed: ${res.status}`);
  return sarvamToSegments(await res.json());
}

/** Chat completion (OpenAI-style messages). Returns text + token usage. */
export async function sarvamChat(messages: { role: "system" | "user" | "assistant"; content: string }[], o: { f?: typeof fetch; maxTokens?: number; json?: boolean } = {}) {
  const r = await call(o.f ?? fetch, "/v1/chat/completions", {
    model: process.env.SARVAM_MODEL || "sarvam-105b",
    messages,
    temperature: 0,
    // sarvam-105b is a reasoning model: thinking tokens are billed and count against max_tokens. `null` turns thinking off
    // (verified: 0 reasoning tokens). Extraction is pattern-matching, not hard reasoning. Opt in with SARVAM_REASONING=low|medium|high.
    reasoning_effort: ["low", "medium", "high"].includes(process.env.SARVAM_REASONING ?? "") ? process.env.SARVAM_REASONING : null,
    max_tokens: o.maxTokens ?? 3000,
    // JSON mode for extraction; free-text answers (Ask, digest) pass json:false.
    ...(o.json === false ? {} : { response_format: { type: "json_object" } }),
  });
  const raw: string = r.choices?.[0]?.message?.content ?? "";
  // Reasoning models may prepend <think>…</think>; keep only the answer.
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  return { text, tokens: (r.usage?.total_tokens as number | undefined) ?? 0, finish: r.choices?.[0]?.finish_reason as string | undefined };
}
