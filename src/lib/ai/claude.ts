import Anthropic from "@anthropic-ai/sdk";

export const claudeKey = () => process.env.ANTHROPIC_API_KEY;
/** Opus 5.5 by default; set CLAUDE_MODEL=claude-haiku-5-5 (or claude-sonnet-5-5) to trade quality for cost. */
export const claudeModel = () => process.env.CLAUDE_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;
const api = () => (client ??= new Anthropic({ apiKey: claudeKey(), maxRetries: 2, timeout: 120_000 }));

export type ClaudeMsg = { role: "system" | "user" | "assistant"; content: string };
export type ClaudeResult = { text: string; tokens: number; model: string; stop: string | null };

/**
 * One Claude completion. `system` messages are folded into the top-level system prompt. Server-side fallback is on, so a
 * safety refusal is re-run on a fallback model instead of failing; a refusal that survives that is returned as stop="refusal".
 * Thinking runs adaptively on this model, so the answer is taken from the text blocks only.
 */
export async function claudeChat(messages: ClaudeMsg[], o: { maxTokens?: number; effort?: "low" | "medium" | "high" } = {}): Promise<ClaudeResult> {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const turns = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  const res = await api().beta.messages.create({
    model: claudeModel(),
    max_tokens: o.maxTokens ?? 4000,
    ...(system ? { system } : {}),
    messages: turns,
    output_config: { effort: o.effort ?? "medium" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  const text = res.content.filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text").map((b) => b.text).join("");
  return { text, tokens: (res.usage?.input_tokens ?? 0) + (res.usage?.output_tokens ?? 0), model: res.model, stop: res.stop_reason ?? null };
}
