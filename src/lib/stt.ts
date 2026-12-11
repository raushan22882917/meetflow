import type { Segment } from "./ai/extract";
import { HttpError } from "./rbac";
import { geminiKey, geminiTranscribe } from "./ai/gemini";

export type SttProvider = "gemini";
/** Speech-to-text uses Google Gemini multimodal audio with speaker diarization. */
export const sttProvider = (): SttProvider | null => (geminiKey() ? "gemini" : null);

/** Transcribe an uploaded recording with speaker diarization via Gemini. */
export async function transcribeAudio(audio: Buffer, mimetype: string): Promise<Segment[]> {
  if (!sttProvider()) throw new HttpError(501, "Audio transcription is not configured: set GEMINI_API_KEY, or paste a transcript instead.");
  return geminiTranscribe(new Uint8Array(audio), mimetype);
}
