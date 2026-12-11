import { aiProvider } from "./extract";
import { geminiChat } from "./gemini";

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

/** One free-text completion through Google Gemini (null when GEMINI_API_KEY is unset). */
export async function chatComplete(
  messages: ChatMsg[],
  maxTokens = 700,
  opts: { googleSearch?: boolean } = {},
): Promise<{ text: string; tokens: number; groundingSources?: { title: string; uri: string }[] } | null> {
  if (!aiProvider()) return null;
  const r = await geminiChat(messages, { maxTokens: Math.max(maxTokens, 1024), googleSearch: opts.googleSearch });
  return { text: r.text, tokens: r.tokens, groundingSources: r.groundingSources };
}
