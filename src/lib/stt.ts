import type { Segment } from "./ai/extract";
import { HttpError } from "./rbac";
import { sarvamKey, sarvamTranscribe } from "./sarvam";

export type SttProvider = "sarvam" | "deepgram";
/** STT_PROVIDER forces one; otherwise Sarvam (best for Hindi/Hinglish) if keyed, else Deepgram. */
export function sttProvider(): SttProvider | null {
  const f = process.env.STT_PROVIDER;
  if (f === "sarvam" && sarvamKey()) return "sarvam";
  if (f === "deepgram" && process.env.DEEPGRAM_API_KEY) return "deepgram";
  if (sarvamKey()) return "sarvam";
  if (process.env.DEEPGRAM_API_KEY) return "deepgram";
  return null;
}

const EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/webm": "webm", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "video/mp4": "mp4", "audio/flac": "flac" };

/** Transcribe an uploaded recording with speaker diarization. Request-bound: keep uploads short (≈ < 4 min of processing). */
export async function transcribeAudio(audio: Buffer, mimetype: string): Promise<Segment[]> {
  const p = sttProvider();
  if (!p) throw new HttpError(501, "Audio transcription not configured: set SARVAM_API_KEY (recommended for Hindi/Hinglish) or DEEPGRAM_API_KEY in .env, or paste a transcript instead.");
  if (p === "sarvam") {
    const ext = EXT[mimetype.split(";")[0]] ?? "mp3";
    return sarvamTranscribe(new Uint8Array(audio), `meeting.${ext}`, { contentType: mimetype, timeoutMs: 230_000 });
  }
  const res = await fetch(
    "https://api.deepgram.com/v1/listen?model=nova-2&diarize=true&punctuate=true&utterances=true&detect_language=true&smart_format=true",
    { method: "POST", headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, "Content-Type": mimetype }, body: new Uint8Array(audio) },
  );
  if (!res.ok) throw new Error(`Deepgram error ${res.status}: ${await res.text()}`);
  return deepgramToSegments(await res.json());
}

export function deepgramToSegments(json: any): Segment[] {
  const utts: any[] = json?.results?.utterances ?? [];
  return utts.map((u) => ({ speaker: `Speaker ${(u.speaker ?? 0) + 1}`, text: String(u.transcript), start: u.start ?? 0, end: u.end ?? 0 }));
}
