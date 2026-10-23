import type { Segment } from "./ai/extract";
import { HttpError } from "./rbac";
import { sarvamKey, sarvamTranscribe } from "./sarvam";

export type SttProvider = "sarvam";
/** Speech-to-text is Sarvam only (diarized, built for Hindi, Hinglish and Indian English). */
export const sttProvider = (): SttProvider | null => (sarvamKey() ? "sarvam" : null);

const EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/webm": "webm", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "video/mp4": "mp4", "audio/flac": "flac" };

/** Transcribe an uploaded recording with speaker diarization. Request-bound: keep uploads short (≈ < 4 min of processing). */
export async function transcribeAudio(audio: Buffer, mimetype: string): Promise<Segment[]> {
  if (!sttProvider()) throw new HttpError(501, "Audio transcription is not configured: set SARVAM_API_KEY, or paste a transcript instead.");
  const ext = EXT[mimetype.split(";")[0]] ?? "mp3";
  return sarvamTranscribe(new Uint8Array(audio), `meeting.${ext}`, { contentType: mimetype, timeoutMs: 230_000 });
}
