import { HttpError } from "./rbac";

/** Speech to text with Gemini: a short WAV clip in, the words out ("" when there is no speech). */
export async function transcribeClip(wavB64: string, f: typeof fetch = fetch): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(503, "Speech recognition is not configured on this server.");
  const model = process.env.GEMINI_STT_MODEL || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [
        { text: "Transcribe the speech in this audio exactly as spoken (English, Hindi or Hinglish; keep the language). Output only the words, nothing else. If there is no clear human speech, output nothing." },
        { inlineData: { mimeType: "audio/wav", data: wavB64 } },
      ] }],
      generationConfig: { temperature: 0, maxOutputTokens: 200, thinkingConfig: { thinkingBudget: 0 } },
    }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!r.ok) throw new HttpError(502, `Speech recognition failed (${r.status}).`);
  const text = String((await r.json())?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join(" ") ?? "");
  return text.replace(/\s+/g, " ").trim();
}

const WAKE = /\b(mish?[ae]?ka|misha|meesha|meet\s?flow|meat\s?flow|meet\s?flo|note\s?maker)\b/i;

/** The question to answer, when someone addressed the bot by name; otherwise null. `prev` is the clip before (a name said at the very end of it). */
export function questionFor(heard: string, prev = ""): string | null {
  const joined = `${prev} ${heard}`.replace(/\s+/g, " ").trim();
  const m = WAKE.exec(joined);
  if (!m) return null;
  const after = joined.slice(m.index + m[0].length).replace(/^[\s,:;.\-–!?]+/, "").replace(/^(bot|ai)\b[\s,:;.\-]*/i, "").trim();
  return after.split(/\s+/).filter(Boolean).length >= 3 ? after.slice(0, 500) : null;
}
