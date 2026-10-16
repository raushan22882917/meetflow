import { db } from "../db";
import { decryptJson } from "../crypto";
import { HttpError } from "../rbac";
import type { Meeting, Task } from "@prisma/client";
import { actionUrl } from "./actions";

/** Webhook-style chat platforms: Discord, Google Chat, Telegram. One rich-message shape, three renderers. */
export type HookProvider = "discord" | "gchat" | "telegram";
export const HOOK_PROVIDERS: HookProvider[] = ["discord", "gchat", "telegram"];
export type Rich = { title: string; text: string; links?: { label: string; url: string }[] };

const HOSTS: Record<"discord" | "gchat", RegExp> = {
  discord: /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+/,
  gchat: /^https:\/\/chat\.googleapis\.com\/v1\/spaces\/[\w-]+\/messages\?/,
};

/** Allow-list the webhook host so a workspace admin can't aim server-side requests at internal addresses. */
export function validateHookUrl(provider: "discord" | "gchat" | "teams", url: string) {
  if (provider === "teams") {
    if (!/^https:\/\/[\w.-]+\.(webhook\.office\.com|logic\.azure\.com|api\.powerplatform\.com|powerautomate\.com)\//.test(url)) throw new HttpError(400, "Paste the Teams incoming-webhook or Workflows URL (…webhook.office.com, …logic.azure.com or …powerplatform.com)");
    return url;
  }
  if (!HOSTS[provider].test(url)) throw new HttpError(400, provider === "discord" ? "Paste a Discord webhook URL (https://discord.com/api/webhooks/…)" : "Paste a Google Chat webhook URL (https://chat.googleapis.com/v1/spaces/…)");
  return url;
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export function render(provider: HookProvider, m: Rich) {
  const links = m.links ?? [];
  if (provider === "discord")
    return { username: "Promisely", embeds: [{ title: m.title.slice(0, 250), description: [m.text, links.map((l) => `[${l.label}](${l.url})`).join("  ·  ")].filter(Boolean).join("\n\n").slice(0, 4000), color: 0x6366f1 }] };
  if (provider === "gchat")
    return { cardsV2: [{ cardId: "af", card: { header: { title: m.title.slice(0, 200) }, sections: [{ widgets: [{ textParagraph: { text: esc(m.text).replace(/\n/g, "<br>") } }, ...(links.length ? [{ buttonList: { buttons: links.map((l) => ({ text: l.label, onClick: { openLink: { url: l.url } } })) } }] : [])] }] } }] };
  return { text: `<b>${esc(m.title)}</b>\n${esc(m.text)}`, parse_mode: "HTML", disable_web_page_preview: true, ...(links.length ? { reply_markup: { inline_keyboard: [links.map((l) => ({ text: l.label, url: l.url }))] } } : {}) };
}

async function target(workspaceId: string, provider: HookProvider) {
  const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider } } });
  if (!i) return null;
  const cfg = (i.config ?? {}) as { webhookUrl?: string; chatId?: string };
  if (provider === "telegram") {
    const token = i.tokensEnc ? decryptJson<{ accessToken: string }>(i.tokensEnc).accessToken : null;
    return token && cfg.chatId ? { url: `https://api.telegram.org/bot${token}/sendMessage`, extra: { chat_id: cfg.chatId } } : null;
  }
  return cfg.webhookUrl ? { url: cfg.webhookUrl, extra: {} } : null;
}

/** Post to one platform. Returns false if it isn't set up; throws on delivery failure. */
export async function postRich(workspaceId: string, provider: HookProvider, m: Rich): Promise<boolean> {
  const t = await target(workspaceId, provider);
  if (!t) return false;
  const r = await fetch(t.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...render(provider, m), ...t.extra }), signal: AbortSignal.timeout(10_000), redirect: "manual" });
  if (!r.ok) throw new Error(`${provider} ${r.status}: ${(await r.text()).slice(0, 120)}`);
  return true;
}

export const taskRich = (task: Task, intro: string, ownerLabel: string): Rich => ({
  title: `${intro}: ${task.title}`.slice(0, 200),
  text: `Owner: ${ownerLabel}\nDue: ${task.due ? task.due.toISOString().slice(0, 10) : "no deadline"} · Priority: ${task.priority.toLowerCase()}${task.sourceQuote ? `\n“${task.sourceQuote.slice(0, 200)}”` : ""}`,
  links: [{ label: "✅ Done", url: actionUrl(task.id, "done") }, { label: "😴 Snooze 24h", url: actionUrl(task.id, "snooze") }, { label: "🆘 Need help", url: actionUrl(task.id, "help") }],
});

export const summaryRich = (m: Meeting, taskCount: number): Rich => ({
  title: `📝 ${m.title}`,
  text: `${(m.summary ?? "").slice(0, 1500)}\n\n${taskCount} action items`,
  links: [{ label: "Open in Promisely", url: `${process.env.APP_URL}/meetings/${m.id}` }],
});

/** Meeting summary to every connected hook platform; failures are logged, never thrown. */
export async function postSummaryEverywhere(workspaceId: string, meeting: Meeting, taskCount: number) {
  const out: Record<string, boolean> = {};
  for (const p of HOOK_PROVIDERS) out[p] = await postRich(workspaceId, p, summaryRich(meeting, taskCount)).catch((e) => (console.warn("[summary]", p, e.message), false));
  return out;
}
