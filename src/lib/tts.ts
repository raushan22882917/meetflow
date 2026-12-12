import { HttpError } from "./rbac";

export type Speech = { audioB64: string; rate: number };

/** Reads "audio/L16;codec=pcm;rate=24000" and returns the sample rate (default 24000). */
export const rateFromMime = (mime: string | undefined): number => {
  const m = /rate=(\d{4,6})/i.exec(mime ?? "");
  return m ? Number(m[1]) : 24000;
};

const gcpToken = async (f: typeof fetch): Promise<string | null> => {
  try {
    const r = await f("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", { headers: { "metadata-flavor": "Google" }, signal: AbortSignal.timeout(2_000) });
    return r.ok ? String((await r.json()).access_token ?? "") || null : null;
  } catch { return null; }
};

/** Strips the 44-byte WAV header Cloud Text-to-Speech puts in front of LINEAR16 audio. */
export const pcmFromWav = (b: Buffer): Buffer => (b.subarray(0, 4).toString() === "RIFF" ? b.subarray(b.indexOf("data") + 8) : b);

/** Fast path (about a second): Google Cloud Text-to-Speech with the app's own service account. Hindi text gets a Hindi voice. */
async function cloudSpeech(text: string, f: typeof fetch): Promise<Speech | null> {
  if (!process.env.K_SERVICE && process.env.TTS_CLOUD !== "1") return null;
  const token = await gcpToken(f);
  if (!token) return null;
  const hindi = /[\u0900-\u097F]/.test(text);
  const name = process.env.TTS_VOICE || (hindi ? "hi-IN-Neural2-A" : "en-IN-Neural2-A");
  try {
    const r = await f("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ input: { text }, voice: { languageCode: hindi ? "hi-IN" : "en-IN", name }, audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: 24000, speakingRate: 1.05 } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return null;
    const c = String((await r.json())?.audioContent ?? "");
    return c ? { audioB64: pcmFromWav(Buffer.from(c, "base64")).toString("base64"), rate: 24000 } : null;
  } catch { return null; }
}

/** Text to speech with Gemini. Returns raw 16-bit mono PCM (base64) for the meeting bot to play into the call. */
export async function synthesizeSpeech(text: string, f: typeof fetch = fetch): Promise<Speech> {
  const fast = await cloudSpeech(text, f);
  if (fast) return fast;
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
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new HttpError(502, `Speech service failed (${r.status}).`);
  const part = (await r.json())?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data)?.inlineData;
  if (!part?.data) throw new HttpError(502, "Speech service returned no audio.");
  return { audioB64: String(part.data), rate: rateFromMime(part.mimeType) };
}
