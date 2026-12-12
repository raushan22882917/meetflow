import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker, markWorkerSeen, startBot } from "@/lib/bot";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/rbac";
import { assertRecordingQuota } from "@/lib/usage";

const LINK = /zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com/;
const iso = z.string().datetime({ offset: true });
const body = z.discriminatedUnion("action", [
  z.object({ meetingId: z.string(), action: z.literal("schedule_meeting"), title: z.string().trim().min(1).max(200), scheduledAt: iso, meetingUrl: z.string().url().refine((u) => LINK.test(u)).optional() }),
  z.object({ meetingId: z.string(), action: z.literal("add_task"), title: z.string().trim().min(1).max(300), owner: z.string().trim().max(100).optional(), due: iso.optional() }),
]);
const MAX_ACTIONS = 8; // per meeting: the model must not loop

/**
 * Something a person asked Mishka to do out loud, after they said yes to it (the worker checks that before calling).
 * Nothing leaves MeetFlow from here: a scheduled meeting is a calendar entry in the workspace, and a task waits for review before any integration sees it.
 */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  markWorkerSeen();
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, select: { id: true, workspaceId: true, organizerId: true, workspace: { select: { plan: true } } } });
  if (!m) throw new HttpError(404, "No such recording job");
  const used = await db.auditLog.count({ where: { entityId: m.id, action: "bot.action" } });
  if (used >= MAX_ACTIONS) throw new HttpError(429, "Too many actions for this meeting.");
  await audit(m.workspaceId, null, "bot.action", "meeting", m.id, { action: b.action });

  if (b.action === "schedule_meeting") {
    const when = new Date(b.scheduledAt);
    if (when.getTime() < Date.now() - 5 * 60_000) throw new HttpError(400, "That time is in the past.");
    let started: { botId: string | null; botProvider: string | null } = { botId: null, botProvider: null };
    const id = crypto.randomUUID();
    if (b.meetingUrl) {
      await assertRecordingQuota(m.workspaceId, m.workspace.plan);
      started = await startBot({ meetingId: id, meetingUrl: b.meetingUrl, joinAt: when, workspaceId: m.workspaceId });
    }
    await db.meeting.create({ data: { id, workspaceId: m.workspaceId, organizerId: m.organizerId, title: b.title, type: "general", source: "BOT", status: "SCHEDULED", scheduledAt: when, startedAt: when, meetingUrl: b.meetingUrl ?? null, botEnabled: !!b.meetingUrl, botId: started.botId, botProvider: started.botProvider } });
    await audit(m.workspaceId, null, "meeting.scheduled", "meeting", id, { by: "mishka", fromMeeting: m.id });
    return { ok: true, message: `Scheduled "${b.title}" in MeetFlow.`, id };
  }

  const t = await db.task.create({ data: { workspaceId: m.workspaceId, meetingId: m.id, title: b.title, ownerName: b.owner ?? null, due: b.due ? new Date(b.due) : null, needsReview: !b.owner || !b.due, sourceQuote: "Asked aloud in the meeting and confirmed by voice.", createdById: m.organizerId } });
  await audit(m.workspaceId, null, "task.created", "task", t.id, { by: "mishka" });
  return { ok: true, message: `Added the task "${b.title}". It waits in MeetFlow for review before anything is sent.`, id: t.id };
});
export const dynamic = "force-dynamic";
