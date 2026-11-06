import { readFile, readdir, rm, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import type { Segment } from "./api.js";

/** Speech-to-text is Sarvam only: diarized, built for Hindi, Hinglish and Indian English. */
const CHUNK_SEC = 50 * 60; // Sarvam batch handles about an hour per file; long meetings go in 50-minute pieces
const CHUNK_BYTES = 18 * 1024 * 1024; // 32 kbps mp3 is ~14 MB/hour, so only recordings past ~75 min are split

export async function transcribe(file: string): Promise<Segment[]> {
  const audio = await readFile(file);
  if (audio.length < 2000) return [];
  if (!process.env.SARVAM_API_KEY) throw new Error("Set SARVAM_API_KEY on the worker to transcribe recordings");
  if (audio.length <= CHUNK_BYTES) return withRetry(() => sarvam(audio));
  const dir = join(dirname(file), `chunks-${Date.now()}`);
  await mkdir(dir, { recursive: true });
  try {
    await new Promise<void>((res, rej) => {
      const p = spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-f", "segment", "-segment_time", String(CHUNK_SEC), "-c", "copy", join(dir, "part-%03d.mp3")], { stdio: "inherit" });
      p.on("error", rej);
      p.on("exit", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg split exited ${c}`))));
    });
    const parts = (await readdir(dir)).filter((f) => f.endsWith(".mp3")).sort();
    const out: Segment[] = [];
    for (let i = 0; i < parts.length; i++) {
      const segs = await withRetry(async () => sarvam(await readFile(join(dir, parts[i]))));
      out.push(...segs.map((s) => ({ ...s, start: s.start + i * CHUNK_SEC, end: s.end + i * CHUNK_SEC })));
    }
    return out;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Sarvam hiccups (rate limits, 5xx, a failed job) are usually gone a minute later: retry before giving up on a recording. */
async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) { last = e; await new Promise((r) => setTimeout(r, 15_000 * (i + 1))); }
  }
  throw last;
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
  return j.transcript ? splitLong(String(j.transcript).trim()).map((text) => ({ speaker: "Speaker", text, start: 0, end: 0 })) : [];
}

/** The app accepts at most 20,000 characters per segment; one over that made it reject the whole transcript. Split at sentence ends. */
export function splitLong(text: string, max = 4000): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const cut = Math.max(rest.lastIndexOf(". ", max), rest.lastIndexOf("? ", max), rest.lastIndexOf("। ", max), rest.lastIndexOf(" ", max));
    const at = cut > max / 2 ? cut + 1 : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}
