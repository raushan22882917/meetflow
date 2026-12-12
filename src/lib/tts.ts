import { HttpError } from "./rbac";

export type Speech = { audioB64: string; rate: number };

/** Reads "audio/L16;codec=pcm;rate=24000" and returns the sample rate (default 24000). */
export const rateFromMime = (mime: string | undefined): number => {
  const m = /rate=(\d{4,6})/i.exec(mime ?? "");
  return m ? Number(m[1]) : 24000;
};

/** Text to speech with Gemini. Returns raw 16-bit mono PCM (base64) for the meeting bot to play into the call. */
export async function synthesizeSpeech(text: string, f: typeof fetch = fetch): Promise<Speech> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(503, "Speech is not configured on this server.");
  const model = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  const voice = process.env.GEMINI_TTS_VOICE || "Kore";
  const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new HttpError(502, `Speech service failed (${r.status}).`);
  const part = (await r.json())?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data)?.inlineData;
  if (!part?.data) throw new HttpError(502, "Speech service returned no audio.");
  return { audioB64: String(part.data), rate: rateFromMime(part.mimeType) };
}
