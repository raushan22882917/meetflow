import { z } from "zod";
import { db } from "./db";
import { sendEmail } from "./comms/email";
import { notifyUser } from "./notify-inbox";
import { assertSafeWebhookUrl } from "./outbound";
import { abs } from "./brand";
import { loadSegments } from "./meetings";
import { dispatch } from "./jobs";
import { ensureProject } from "./projects";

export const TRIGGERS = { "meeting.processed": "A meeting finishes processing", "task.created": "A task is approved" } as const;
export type Trigger = keyof typeof TRIGGERS;

export const conditionsSchema = z.object({
  meetingTypes: z.array(z.string().max(40)).max(10).optional(), // meeting.processed
  keywords: z.array(z.string().trim().min(1).max(60)).max(10).optional(), // any of these said in the meeting
  minTasks: z.number().int().min(0).max(100).optional(),
  hasUnassigned: z.boolean().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(), // task.created
}).strict();

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("email"), to: z.enum(["organizer", "owner", "members"]), subject: z.string().max(200), body: z.string().max(4000) }),
  z.object({ type: z.literal("inbox"), to: z.enum(["organizer", "owner", "members"]), text: z.string().max(300) }),
  z.object({ type: z.literal("webhook"), url: z.string().url().max(500) }),
  z.object({ type: z.literal("create_task"), title: z.string().min(1).max(300), ownerId: z.string().nullable().optional(), dueInDays: z.number().int().min(0).max(365).optional(), project: z.string().max(80).nullable().optional() }),
]);
export type Action = z.infer<typeof actionSchema>;
export const automationInput = z.object({ name: z.string().trim().min(1).max(80), enabled: z.boolean().default(true), trigger: z.enum(["meeting.processed", "task.created"]), conditions: conditionsSchema.default({}), actions: z.array(actionSchema).min(1).max(5) });

export type Vars = Record<string, string>;
/** {{meeting.title}} style placeholders; unknown ones are left blank rather than printed. */
export const render = (tpl: string, v: Vars) => tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, k) => v[k] ?? "");

type MeetingFacts = { type: string; taskCount: number; unassigned: number; text: string };
type TaskFacts = { priority: string };
export function matches(c: z.infer<typeof conditionsSchema>, f: { meeting?: MeetingFacts; task?: TaskFacts }) {
  if (f.meeting) {
    if (c.meetingTypes?.length && !c.meetingTypes.includes(f.meeting.type)) return false;
    if (c.minTasks !== undefined && f.meeting.taskCount < c.minTasks) return false;
    if (c.hasUnassigned && f.meeting.unassigned === 0) return false;
    if (c.keywords?.length && !c.keywords.some((k) => f.meeting!.text.includes(k.toLowerCase()))) return false;
  }
  if (f.task && c.priority && f.task.priority !== c.priority) return false;
  return true;
}

async function recipients(workspaceId: string, to: "organizer" | "owner" | "members", who: { organizerId?: string | null; ownerId?: string | null }) {
  if (to === "members") return (await db.membership.findMany({ where: { workspaceId }, select: { userId: true } })).map((m) => m.userId);
  const id = to === "organizer" ? who.organizerId : who.ownerId;
  return id ? [id] : [];
}

async function runAction(a: Action, workspaceId: string, vars: Vars, who: { organizerId?: string | null; ownerId?: string | null }, link: string) {
  if (a.type === "email" || a.type === "inbox") {
    const ids = await recipients(workspaceId, a.to, who);
    if (!ids.length) return `no ${a.to} to notify`;
    for (const userId of ids) {
      if (a.type === "inbox") await notifyUser({ workspaceId, userId, type: "system", text: render(a.text, vars), href: link, email: false });
      else {
        const u = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
        if (u?.email) await sendEmail(u.email, render(a.subject, vars), `<p style="white-space:pre-line">${render(a.body, vars).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</p><p><a href="${abs(link)}">Open in Notemaker</a></p>`);
      }
    }
    return `${a.type} to ${ids.length}`;
  }
  if (a.type === "webhook") {
    const url = assertSafeWebhookUrl(a.url);
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-notemaker-event": "automation" }, body: JSON.stringify({ ...vars, link: abs(link) }), signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!r.ok) throw new Error(`webhook answered ${r.status}`);
    return `webhook ${r.status}`;
  }
  const project = await ensureProject(workspaceId, a.project ?? null);
  const owner = a.ownerId ? await db.user.findFirst({ where: { id: a.ownerId, memberships: { some: { workspaceId } } } }) : null;
  // Created directly (not through the approval path) so an automation can never trigger itself.
  const t = await db.task.create({ data: { workspaceId, title: render(a.title, vars).slice(0, 300), status: "TODO", priority: "MEDIUM", ownerId: owner?.id ?? null, ownerName: owner?.name ?? null, ownerEmail: owner?.email ?? null, due: a.dueInDays !== undefined ? new Date(Date.now() + a.dueInDays * 86400_000) : null, project, confidence: 1, needsReview: !owner } });
  await dispatch("task/approved", { taskId: t.id });
  return `task created`;
}

/** Run every enabled automation for this trigger. Failures are logged per automation and never break the caller. */
export async function runAutomations(workspaceId: string, trigger: Trigger, ids: { meetingId?: string; taskId?: string }, opts: { dryRun?: boolean; only?: string } = {}) {
  const list = await db.automation.findMany({ where: { workspaceId, trigger, ...(opts.only ? { id: opts.only } : { enabled: true }) } });
  if (!list.length) return [];
  const meeting = ids.meetingId ? await db.meeting.findFirst({ where: { id: ids.meetingId, workspaceId }, include: { tasks: { where: { status: { notIn: ["REJECTED"] } } }, organizer: true } }) : null;
  const task = ids.taskId ? await db.task.findFirst({ where: { id: ids.taskId, workspaceId }, include: { meeting: { include: { organizer: true } } } }) : null;
  const m = meeting ?? task?.meeting ?? null;
  const out: { id: string; status: string; detail: string }[] = [];
  for (const au of list) {
    const log = async (status: string, detail: string) => { out.push({ id: au.id, status, detail }); if (!opts.dryRun) await db.automationRun.create({ data: { automationId: au.id, workspaceId, status, detail: detail.slice(0, 1000) } }).catch(() => {}); };
    try {
      if (!opts.dryRun && (await db.automationRun.count({ where: { automationId: au.id, createdAt: { gte: new Date(Date.now() - 3600_000) } } })) >= 60) { await log("skipped", "rate limit: 60 runs per hour"); continue; }
      const c = conditionsSchema.parse(au.conditions);
      const text = meeting ? (await loadSegments(meeting.id)).map((s) => s.text).join(" ").toLowerCase() : "";
      const facts = { meeting: meeting ? { type: meeting.type, taskCount: meeting.tasks.length, unassigned: meeting.tasks.filter((t) => !t.ownerId).length, text } : undefined, task: task ? { priority: task.priority } : undefined };
      if (!matches(c, facts)) { await log("skipped", "conditions not met"); continue; }
      const vars: Vars = {
        "meeting.title": m?.title ?? "", "meeting.summary": m?.executiveSummary ?? m?.summary ?? "", "meeting.tasks": String(meeting?.tasks.length ?? ""), "meeting.url": m ? abs(`/meetings/${m.id}`) : "",
        "task.title": task?.title ?? "", "task.owner": task?.ownerName ?? "", "task.due": task?.due?.toISOString().slice(0, 10) ?? "", "task.priority": task?.priority.toLowerCase() ?? "",
      };
      if (opts.dryRun) { await log("ok", `would run: ${(au.actions as Action[]).map((a) => a.type).join(", ")}`); continue; }
      const notes: string[] = [];
      for (const raw of au.actions as unknown[]) notes.push(await runAction(actionSchema.parse(raw), workspaceId, vars, { organizerId: m?.organizerId, ownerId: task?.ownerId }, m ? `/meetings/${m.id}` : "/tasks"));
      await log("ok", notes.join("; "));
    } catch (e) {
      await log("error", (e as Error).message);
    }
  }
  return out;
}
