import { db } from "../db";
import { sendEmail } from "./email";
import { dmTask } from "./slack";
import { teamsTaskCard } from "./teams";
import { whatsappTask } from "./whatsapp";
import { actionUrl } from "./actions";
import { postRich, taskRich } from "./hooks";
import { parseSettings } from "../settings";
import { PLANS } from "../plans";
import type { Task } from "@prisma/client";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const btn = (href: string, label: string, bg: string) => `<a href="${href}" style="display:inline-block;margin-right:8px;padding:8px 14px;border-radius:6px;background:${bg};color:#fff;text-decoration:none;font-size:14px">${label}</a>`;

/** Notify a task owner on their workspace's preferred channel; any failure falls back to email (with action buttons). */
export async function notifyTaskOwner(task: Task, intro: string): Promise<string> {
  if (!task.ownerId) return "skipped";
  const ws = await db.workspace.findUnique({ where: { id: task.workspaceId } });
  const pref = parseSettings(ws?.settings).notifyChannel;
  const owner = await db.user.findUnique({ where: { id: task.ownerId } });
  try {
    if (pref === "SLACK" && (await dmTask(task.workspaceId, task, intro))) return "SLACK";
    if (pref === "TEAMS" && (await teamsTaskCard(task.workspaceId, task, intro, owner?.name ?? task.ownerName ?? "owner"))) return "TEAMS";
    const hook = ({ DISCORD: "discord", GCHAT: "gchat", TELEGRAM: "telegram" } as const)[pref as "DISCORD" | "GCHAT" | "TELEGRAM"];
    if (hook && (await postRich(task.workspaceId, hook, taskRich(task, intro, owner?.name ?? task.ownerName ?? "owner")))) return pref;
    if (pref === "WHATSAPP" && PLANS[ws?.plan ?? "FREE"].whatsapp && (await whatsappTask(task, intro))) return "WHATSAPP";
  } catch (e) {
    console.warn(`[notify] ${pref} failed, falling back to email:`, (e as Error).message);
  }
  if (!owner?.email) return "skipped";
  await sendEmail(
    owner.email,
    `${intro}: ${task.title}`.slice(0, 150),
    `<p>${esc(intro)}</p><h3>${esc(task.title)}</h3><p>Due: ${task.due ? task.due.toISOString().slice(0, 10) : "no deadline"} · Priority: ${task.priority.toLowerCase()}</p><p>${btn(actionUrl(task.id, "done"), "✅ Done", "#059669")}${btn(actionUrl(task.id, "snooze"), "😴 Snooze 24h", "#64748b")}${btn(actionUrl(task.id, "help"), "🆘 Need help", "#d97706")}</p>`,
  );
  return "EMAIL";
}
