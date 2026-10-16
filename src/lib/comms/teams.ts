import { db } from "../db";
import { actionUrl } from "./actions";
import type { Task, Meeting } from "@prisma/client";

async function webhookUrl(workspaceId: string) {
  const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "teams" } } });
  return ((i?.config as any)?.webhookUrl as string | undefined) ?? null;
}

async function post(url: string, body: unknown[], actions: unknown[] = []) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", content: { $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", body, actions } }] }),
  });
  if (!r.ok) throw new Error(`Teams webhook ${r.status}`);
}

/** Incoming-webhook cards can't carry callbacks, so buttons are signed links to a confirm page. */
export async function teamsTaskCard(workspaceId: string, task: Task, intro: string, ownerLabel: string) {
  const url = await webhookUrl(workspaceId);
  if (!url) return false;
  await post(
    url,
    [
      { type: "TextBlock", text: `${intro} — ${ownerLabel}`, weight: "Bolder", wrap: true },
      { type: "TextBlock", text: task.title, wrap: true },
      { type: "TextBlock", text: `Due: ${task.due ? task.due.toISOString().slice(0, 10) : "no deadline"} · Priority: ${task.priority.toLowerCase()}`, isSubtle: true, wrap: true },
    ],
    [
      { type: "Action.OpenUrl", title: "✅ Done", url: actionUrl(task.id, "done") },
      { type: "Action.OpenUrl", title: "😴 Snooze 24h", url: actionUrl(task.id, "snooze") },
      { type: "Action.OpenUrl", title: "🆘 Need help", url: actionUrl(task.id, "help") },
      { type: "Action.OpenUrl", title: "👥 Reassign", url: `${process.env.APP_URL}/tasks` },
    ],
  );
  return true;
}

export async function postTeamsSummary(workspaceId: string, meeting: Meeting, taskCount: number) {
  const url = await webhookUrl(workspaceId);
  if (!url) return false;
  await post(url, [
    { type: "TextBlock", text: `📝 ${meeting.title}`, weight: "Bolder", size: "Medium", wrap: true },
    { type: "TextBlock", text: meeting.summary ?? "", wrap: true },
    { type: "TextBlock", text: `${taskCount} action items`, isSubtle: true },
  ], [{ type: "Action.OpenUrl", title: "Open in Promisely", url: `${process.env.APP_URL}/meetings/${meeting.id}` }]);
  return true;
}
