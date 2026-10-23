import OpenAI from "openai";
import { aiProvider, DEFAULT_MODEL } from "./extract";
import { sarvamChat } from "../sarvam";

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

/** One free-text completion through whichever provider is configured (null when none is: callers fall back to excerpts). */
export async function chatComplete(messages: ChatMsg[], maxTokens = 700): Promise<{ text: string; tokens: number } | null> {
  const provider = aiProvider();
  if (!provider) return null;
  if (provider === "sarvam") {
    const r = await sarvamChat(messages, { maxTokens });
    return { text: r.text, tokens: r.tokens };
  }
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 2, timeout: 60_000 });
  const res = await openai.chat.completions.create({ model: process.env.OPENAI_MODEL || DEFAULT_MODEL, temperature: 0.1, max_completion_tokens: maxTokens, messages });
  return { text: res.choices[0]?.message?.content ?? "", tokens: res.usage?.total_tokens ?? 0 };
}
