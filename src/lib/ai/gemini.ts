import { GoogleGenAI } from "@google/genai";
import { db } from "../db";
import type { Segment } from "./extract";

export const geminiKey = () => process.env.GEMINI_API_KEY?.trim() || "";
export const geminiModel = () => process.env.GEMINI_MODEL || "gemini-2.5-flash";
export const geminiLiveModel = () => process.env.GEMINI_LIVE_MODEL || "gemini-2.5-flash-native-audio-preview-12-2025";
export const geminiEmbedModel = () => process.env.GEMINI_EMBED_MODEL || "text-embedding-004";

let _client: GoogleGenAI | null = null;
export function geminiClient(): GoogleGenAI {
  const apiKey = geminiKey();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  return (_client ??= new GoogleGenAI({ apiKey }));
}

export type GeminiMsg = { role: "system" | "user" | "assistant"; content: string };

export type GeminiChatResult = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  tokens: number;
  model: string;
  finish: string | null;
  groundingSources?: { title: string; uri: string }[];
};

/** Rough per-million token pricing (USD) for unit economics tracking. */
export function estimateGeminiCostUsd(opts: { model?: string; inputTokens?: number; outputTokens?: number; audioSec?: number }): number {
  const m = (opts.model ?? geminiModel()).toLowerCase();
  const inRate = m.includes("pro") ? 1.25 : 0.15;
  const outRate = m.includes("pro") ? 10.0 : 0.60;
  const tokenCost = ((opts.inputTokens ?? 0) * inRate + (opts.outputTokens ?? 0) * outRate) / 1_000_000;
  const audioCost = ((opts.audioSec ?? 0) / 60) * 0.005;
  return Number((tokenCost + audioCost).toFixed(6));
}

export async function recordGeminiUsage(data: {
  workspaceId: string;
  userId?: string | null;
  meetingId?: string | null;
  kind: "live" | "extract" | "stt" | "chat" | "embed" | "grounding";
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  audioSec?: number;
  toolCalls?: number;
}) {
  const model = data.model ?? geminiModel();
  const costUsd = estimateGeminiCostUsd({ model, inputTokens: data.inputTokens, outputTokens: data.outputTokens, audioSec: data.audioSec });
  await db.geminiUsageEvent.create({
    data: {
      workspaceId: data.workspaceId,
      userId: data.userId ?? null,
      meetingId: data.meetingId ?? null,
      kind: data.kind,
      model,
      inputTokens: data.inputTokens ?? 0,
      outputTokens: data.outputTokens ?? 0,
      audioSec: data.audioSec ?? 0,
      toolCalls: data.toolCalls ?? 0,
      costUsd,
    },
  }).catch(() => {});
}

export async function geminiChat(
  messages: GeminiMsg[],
  opts: { maxTokens?: number; json?: boolean; googleSearch?: boolean; temperature?: number } = {},
): Promise<GeminiChatResult> {
  const ai = geminiClient();
  const model = geminiModel();
  const systemInstruction = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");

  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const res = await ai.models.generateContent({
    model,
    contents,
    config: {
      ...(systemInstruction ? { systemInstruction } : {}),
      maxOutputTokens: opts.maxTokens ?? 4096,
      temperature: opts.temperature ?? 0.2,
      ...(opts.json ? { responseMimeType: "application/json" } : {}),
      ...(opts.googleSearch ? { tools: [{ googleSearch: {} }] } : {}),
    },
  });

  const text = res.text ?? "";
  const inputTokens = res.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = res.usageMetadata?.candidatesTokenCount ?? 0;
  const finish = res.candidates?.[0]?.finishReason ?? null;
  const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundingSources = chunks
    .map((c: any) => (c.web?.uri ? { title: String(c.web.title ?? c.web.uri), uri: String(c.web.uri) } : null))
    .filter((x: any): x is { title: string; uri: string } => !!x);

  return {
    text,
    inputTokens,
    outputTokens,
    tokens: inputTokens + outputTokens,
    model,
    finish: finish ? String(finish).toLowerCase() : null,
    groundingSources: groundingSources.length ? groundingSources : undefined,
  };
}

/** Multimodal Gemini STT with speaker diarization and timestamps (English, Hindi, Hinglish, and 20+ languages). */
export async function geminiTranscribe(audio: Uint8Array, mimetype: string): Promise<Segment[]> {
  const ai = geminiClient();
  const model = geminiModel();
  const mime = mimetype.split(";")[0] || "audio/mpeg";
  const prompt = `Transcribe this meeting audio verbatim with speaker diarization and timestamps.
Auto-detect the language (English, Hindi, Hinglish, or other). Keep Hinglish/English in Latin script.
Return ONLY a JSON array of objects: [{"speaker": "Speaker 1", "text": "...", "start": 0, "end": 5.2}].
"start" and "end" must be numbers in seconds. Merge consecutive sentences by the same speaker into natural turns.`;

  const base64 = Buffer.from(audio).toString("base64");
  const res = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: mime, data: base64 } },
          { text: prompt },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      temperature: 0,
    },
  });

  const raw = (res.text ?? "[]").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((s: any) => ({
      speaker: String(s.speaker || "Speaker"),
      text: String(s.text || "").trim(),
      start: Number(s.start) || 0,
      end: Number(s.end) || 0,
    }))
    .filter((s) => s.text.length > 0);
}

/** Compute embedding vector for a text string using Gemini embeddings. */
export async function geminiEmbed(text: string): Promise<number[] | null> {
  if (!geminiKey() || !text.trim()) return null;
  const ai = geminiClient();
  const res = await ai.models.embedContent({
    model: geminiEmbedModel(),
    contents: text.slice(0, 8000),
  });
  return res.embeddings?.[0]?.values ?? null;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : 0;
}
