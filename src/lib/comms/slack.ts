import { createHmac, timingSafeEqual } from "crypto";
import { db } from "../db";
import { decryptJson } from "../crypto";
import { api, env } from "../integrations/http";
import type { Task, Meeting } from "@prisma/client";

export async function slackToken(workspaceId: string): Promise<{ token: string; channel?: string } | null> {
  const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "slack" } } });
  if (!i?.tokensEnc) return null;
  return { token: decryptJson<{ accessToken: string }>(i.tokensEnc).accessToken, channel: (i.config as any)?.channel };
}

export async function slack(token: string, method: string, body: Record<string, unknown>, f: typeof fetch = fetch) {
  const r = await api<any>(f, `https://slack.com/api/${method}`, { token, json: body });
  if (!r.ok) throw new Error(`Slack ${method}: ${r.error}`);
  return r;
}

export function verifySlackSignature(rawBody: string, ts: string | null, sig: string | null, secret = env("SLACK_SIGNING_SECRET")) {
  if (!ts || !sig || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const exp = "v0=" + createHmac("sha256", secret).update(`v0:${ts}:${rawBody}`).digest("hex");
  return exp.length === sig.length && timingSafeEqual(Buffer.from(exp), Buffer.from(sig));
}

const when = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "no deadline");

export function taskBlocks(t: Pick<Task, "id" | "title" | "due" | "priority" | "sourceQuote">, intro?: string) {
  return [
    { type: "section", text: { type: "mrkdwn", text: `${intro ? intro + "\n" : ""}*${t.title}*\nDue: ${when(t.due)} · Priority: ${t.priority.toLowerCase()}${t.sourceQuote ? `\n> ${t.sourceQuote.slice(0, 200)}` : ""}` } },
    {
      type: "actions",
      block_id: `task:${t.id}`,
      elements: [
        { type: "button", style: "primary", text: { type: "plain_text", text: "✅ Done" }, action_id: "task_done", value: t.id },
        { type: "button", text: { type: "plain_text", text: "😴 Snooze 24h" }, action_id: "task_snooze", value: t.id },
        { type: "button", text: { type: "plain_text", text: "👥 Reassign" }, action_id: "task_reassign", value: t.id },
        { type: "button", text: { type: "plain_text", text: "🆘 Need help" }, action_id: "task_help", value: t.id },
      ],
    },
  ];
}

export async function postMeetingSummary(workspaceId: string, meeting: Meeting, taskCount: number) {
  const s = await slackToken(workspaceId);
  if (!s?.channel) return false;
  await slack(s.token, "chat.postMessage", {
    channel: s.channel,
    text: `Meeting summary: ${meeting.title}`,
    blocks: [
      { type: "header", text: { type: "plain_text", text: `📝 ${meeting.title}`.slice(0, 150) } },
      { type: "section", text: { type: "mrkdwn", text: (meeting.summary ?? "").slice(0, 2800) || "_No summary_" } },
      { type: "section", text: { type: "mrkdwn", text: `*${taskCount}* action items · <${process.env.APP_URL}/meetings/${meeting.id}|Open in Notemaker>` } },
    ],
  });
  return true;
}

/** Resolve (and cache) a member's Slack user id by email. */
export async function slackUserFor(workspaceId: string, userId: string, token: string): Promise<string | null> {
  const m = await db.membership.findFirst({ where: { workspaceId, userId }, include: { user: true } });
  if (!m) return null;
  const cached = (m.externalIds as any)?.slack ?? m.user.slackUserId;
  if (cached) return cached;
  if (!m.user.email) return null;
  try {
    const r = await slack(token, "users.lookupByEmail", { email: m.user.email });
    await db.membership.update({ where: { id: m.id }, data: { externalIds: { ...(m.externalIds as object), slack: r.user.id } } });
    return r.user.id;
  } catch {
    return null;
  }
}

export async function dmTask(workspaceId: string, task: Task, intro?: string): Promise<boolean> {
  const s = await slackToken(workspaceId);
  if (!s || !task.ownerId) return false;
  const sid = await slackUserFor(workspaceId, task.ownerId, s.token);
  if (!sid) return false;
  await slack(s.token, "chat.postMessage", { channel: sid, text: `Task: ${task.title}`, blocks: taskBlocks(task, intro) });
  return true;
}
