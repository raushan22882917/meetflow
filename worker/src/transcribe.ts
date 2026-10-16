import { readFile } from "node:fs/promises";
import type { Segment } from "./api.js";

/**
 * STT_PROVIDER=sarvam|deepgram|openai forces one; otherwise the first configured of
 * Sarvam (best for Hindi/Hinglish, diarized) → Deepgram (diarized) → OpenAI Whisper (no speaker labels).
 */
function provider(): "sarvam" | "deepgram" | "openai" | null {
  const f = process.env.STT_PROVIDER as string | undefined;
  const has = { sarvam: !!process.env.SARVAM_API_KEY, deepgram: !!process.env.DEEPGRAM_API_KEY, openai: !!process.env.OPENAI_API_KEY };
  if (f && f in has && has[f as keyof typeof has]) return f as "sarvam" | "deepgram" | "openai";
  return has.sarvam ? "sarvam" : has.deepgram ? "deepgram" : has.openai ? "openai" : null;
}

export async function transcribe(file: string): Promise<Segment[]> {
  const audio = await readFile(file);
  if (audio.length < 2000) return [];
  const p = provider();
  if (p === "sarvam") return sarvam(audio);
  if (p === "deepgram") return deepgram(audio);
  if (p === "openai") return whisper(audio);
  throw new Error("Set SARVAM_API_KEY, DEEPGRAM_API_KEY or OPENAI_API_KEY on the worker to transcribe recordings");
}

/* ---------- Sarvam: batch job with diarization (create → upload → start → poll → download) ---------- */
const SARVAM = "https://api.sarvam.ai";
async function sv(path: string, body?: unknown): Promise<any> {
  const r = await fetch(`${SARVAM}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`Sarvam ${path} ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : {};
}

async function sarvam(audio: Buffer): Promise<Segment[]> {
  const job = await sv("/speech-to-text/job/v1", {
    job_parameters: { model: process.env.SARVAM_STT_MODEL || "saaras:v4", mode: process.env.SARVAM_STT_MODE || "transcribe", language_code: process.env.SARVAM_STT_LANGUAGE || "unknown", with_timestamps: true, with_diarization: true },
  });
  const name = "meeting.mp3";
  const up = await sv("/speech-to-text/job/v1/upload-files", { job_id: job.job_id, files: [name] });
  const put = await fetch(up.upload_urls[name].file_url, { method: "PUT", headers: { "x-ms-blob-type": "BlockBlob", "content-type": "audio/mpeg" }, body: new Uint8Array(audio) });
  if (!put.ok) throw new Error(`Sarvam upload failed: ${put.status}`);
  await sv(`/speech-to-text/job/v1/${job.job_id}/start`, {});
  const deadline = Date.now() + 45 * 60_000;
  let st: any;
  do {
    await new Promise((r) => setTimeout(r, 5000));
    st = await sv(`/speech-to-text/job/v1/${job.job_id}/status`);
    if (Date.now() > deadline) throw new Error("Sarvam transcription timed out");
  } while (st.job_state !== "Completed" && st.job_state !== "Failed");
  const out = st.job_details?.[0]?.outputs?.[0]?.file_name;
  if (st.job_state === "Failed" || !out) throw new Error(`Sarvam failed: ${st.job_details?.[0]?.error_message ?? st.error_message ?? "no output"}`);
  const dl = await sv("/speech-to-text/job/v1/download-files", { job_id: job.job_id, files: [out] });
  const res = await fetch(dl.download_urls[out].file_url);
  if (!res.ok) throw new Error(`Sarvam download failed: ${res.status}`);
  const j: any = await res.json();
  const entries: any[] = j.diarized_transcript?.entries ?? [];
  if (entries.length) return entries.map((e) => ({ speaker: `Speaker ${Number(e.speaker_id) + 1 || e.speaker_id}`, text: String(e.transcript).trim(), start: e.start_time_seconds ?? 0, end: e.end_time_seconds ?? 0 })).filter((s) => s.text);
  return j.transcript ? [{ speaker: "Speaker", text: String(j.transcript).trim(), start: 0, end: 0 }] : [];
}

/* ---------- Deepgram ---------- */
async function deepgram(audio: Buffer): Promise<Segment[]> {
  const r = await fetch("https://api.deepgram.com/v1/listen?model=nova-2&diarize=true&punctuate=true&utterances=true&detect_language=true&smart_format=true", {
    method: "POST", headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, "Content-Type": "audio/mpeg" }, body: new Uint8Array(audio),
  });
  if (!r.ok) throw new Error(`Deepgram ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j: any = await r.json();
  return (j.results?.utterances ?? []).map((u: any) => ({ speaker: `Speaker ${(u.speaker ?? 0) + 1}`, text: String(u.transcript), start: u.start ?? 0, end: u.end ?? 0 })).filter((s: Segment) => s.text.trim());
}

/* ---------- OpenAI Whisper ---------- */
async function whisper(audio: Buffer): Promise<Segment[]> {
  if (audio.length > 24 * 1024 * 1024) throw new Error("Recording exceeds Whisper's 25 MB limit; use Sarvam or Deepgram for long meetings");
  const f = new FormData();
  f.set("file", new Blob([new Uint8Array(audio)], { type: "audio/mpeg" }), "meeting.mp3");
  f.set("model", "whisper-1");
  f.set("response_format", "verbose_json");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: f });
  if (!r.ok) throw new Error(`Whisper ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j: any = await r.json();
  return (j.segments ?? []).map((s: any) => ({ speaker: "Speaker", text: String(s.text).trim(), start: s.start, end: s.end })).filter((s: Segment) => s.text);
}
