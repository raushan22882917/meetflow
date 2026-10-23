import { aiProvider } from "./extract";
import { claudeChat } from "./claude";
import { sarvamChat, sarvamKey } from "../sarvam";

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

/** One free-text completion through Claude or Sarvam, whichever is configured (null when neither is: callers fall back to excerpts). */
export async function chatComplete(messages: ChatMsg[], maxTokens = 700): Promise<{ text: string; tokens: number } | null> {
  const provider = aiProvider();
  if (!provider) return null;
  if (provider === "claude") {
    try {
      const r = await claudeChat(messages, { maxTokens: Math.max(maxTokens, 1500), effort: "low" });
      if (r.text.trim() && r.stop !== "refusal") return { text: r.text, tokens: r.tokens };
    } catch (e) {
      if (!sarvamKey() || process.env.AI_PROVIDER === "claude") throw e;
    }
    if (!sarvamKey()) return null;
  }
  const r = await sarvamChat(messages, { maxTokens, json: false });
  return { text: r.text, tokens: r.tokens };
}
