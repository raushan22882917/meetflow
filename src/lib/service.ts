import { z } from "zod";
import type { Prisma, Task } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./rbac";
import { dispatch } from "./jobs";
import { audit } from "./audit";
import { approveTask, reassignTask, rejectTask, setStatus } from "./tasks";
import { parseTranscript } from "./transcript";
import { assertMeetingQuota, createMeetingFromSegments } from "./meetings";
import { resolveDueDate } from "./dates";
import type { KeyCtx } from "./apikey";

/** Business logic shared by the REST API, the MCP server and (where sensible) the UI routes. */

const status = z.enum(["PENDING_REVIEW", "TODO", "IN_PROGRESS", "DONE", "REJECTED"]);
const priority = z.enum(["LOW", "MEDIUM", "HIGH"]);
const date = z.string().refine((v) => !!resolveDueDate(v, new Date()), "Use YYYY-MM-DD").nullable();

export const taskCreateSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).nullish(),
  owner_email: z.string().email().nullish(),
  owner_id: z.string().nullish(),
  due_date: date.optional(),
  priority: priority.default("MEDIUM"),
  project: z.string().max(200).nullish(),
  meeting_id: z.string().nullish(),
  status: z.enum(["PENDING_REVIEW", "TODO"]).default("TODO"),
});
export const taskUpdateSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(5000).nullable().optional(),
  owner_email: z.string().email().nullable().optional(),
  owner_id: z.string().nullable().optional(),
  due_date: date.optional(),
  priority: priority.optional(),
  project: z.string().max(200).nullable().optional(),
  status: status.optional(),
});
export const taskListSchema = z.object({
  status: status.optional(),
  owner_email: z.string().email().optional(),
  meeting_id: z.string().optional(),
  overdue: z.coerce.boolean().optional(),
  due_before: z.string().optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().optional(),
});
export const meetingCreateSchema = z.object({
  title: z.string().min(1).max(200),
  transcript: z.string().min(10).max(1_000_000).describe("Plain text, one `Speaker: text` per line; optional [mm:ss] timestamps"),
  type: z.string().max(50).default("general"),
  started_at: z.string().datetime().optional(),
});
export const listSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), cursor: z.string().optional(), q: z.string().max(200).optional() });

type TaskRow = Task & { owner: { id: string; name: string | null; email: string | null } | null; links: { provider: string; externalId: string; url: string | null }[] };
const taskInclude = { owner: { select: { id: true, name: true, email: true } }, links: true } satisfies Prisma.TaskInclude;

export const toTask = (t: TaskRow) => ({
  id: t.id, title: t.title, description: t.description, status: t.status, priority: t.priority,
  owner: t.owner ? { id: t.owner.id, name: t.owner.name, email: t.owner.email } : t.ownerName ? { id: null, name: t.ownerName, email: t.ownerEmail } : null,
  due_date: t.due ? t.due.toISOString().slice(0, 10) : null,
  meeting_id: t.meetingId, project: t.project, confidence: t.confidence, needs_review: t.needsReview, source_quote: t.sourceQuote,
  external: t.links.map((l) => ({ provider: l.provider, id: l.externalId, url: l.url })),
  created_at: t.createdAt.toISOString(), updated_at: t.updatedAt.toISOString(), completed_at: t.completedAt?.toISOString() ?? null,
});

const page = <T extends { id: string }>(rows: T[], limit: number) => ({ has_more: rows.length > limit, next_cursor: rows.length > limit ? rows[limit - 1].id : null, rows: rows.slice(0, limit) });

async function memberByEmail(workspaceId: string, email: string) {
  const m = await db.membership.findFirst({ where: { workspaceId, user: { email: email.toLowerCase() } } });
  if (!m) throw new HttpError(422, `No workspace member with email ${email}`);
  return m.userId;
}

export async function listTasks(c: KeyCtx, q: z.infer<typeof taskListSchema>) {
  const where: Prisma.TaskWhereInput = {
    workspaceId: c.workspaceId,
    ...(q.status ? { status: q.status } : {}),
    ...(q.meeting_id ? { meetingId: q.meeting_id } : {}),
    ...(q.owner_email ? { owner: { email: q.owner_email.toLowerCase() } } : {}),
    ...(q.overdue ? { due: { lt: new Date() }, status: { in: ["TODO", "IN_PROGRESS"] } } : {}),
    ...(q.due_before ? { due: { lt: new Date(q.due_before) } } : {}),
    ...(q.q ? { title: { contains: q.q, mode: "insensitive" } } : {}),
  };
  const rows = await db.task.findMany({ where, include: taskInclude, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: q.limit + 1, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}) });
  const p = page(rows, q.limit);
  return { data: p.rows.map(toTask), has_more: p.has_more, next_cursor: p.next_cursor };
}

export async function getTask(c: KeyCtx, id: string) {
  const t = await db.task.findFirst({ where: { id, workspaceId: c.workspaceId }, include: taskInclude });
  if (!t) throw new HttpError(404, "Task not found");
  return toTask(t);
}

export async function createTask(c: KeyCtx, input: z.infer<typeof taskCreateSchema>) {
  let ownerId = input.owner_id ?? null;
  if (!ownerId && input.owner_email) ownerId = await memberByEmail(c.workspaceId, input.owner_email);
  if (ownerId && !(await db.membership.findFirst({ where: { workspaceId: c.workspaceId, userId: ownerId } }))) throw new HttpError(422, "owner is not a workspace member");
  if (input.meeting_id && !(await db.meeting.findFirst({ where: { id: input.meeting_id, workspaceId: c.workspaceId } }))) throw new HttpError(422, "meeting_id not found");
  const owner = ownerId ? await db.user.findUnique({ where: { id: ownerId } }) : null;
  const dueStr = input.due_date ? resolveDueDate(input.due_date, new Date()) : null;
  const t = await db.task.create({
    data: {
      workspaceId: c.workspaceId, meetingId: input.meeting_id ?? null, title: input.title, description: input.description ?? null,
      ownerId, ownerName: owner?.name ?? null, ownerEmail: owner?.email ?? null, due: dueStr ? new Date(`${dueStr}T17:00:00.000Z`) : null,
      priority: input.priority, project: input.project ?? null, status: input.status, confidence: 1, needsReview: !ownerId || !dueStr,
    },
    include: taskInclude,
  });
  await audit(c.workspaceId, c.actorId, "task.created_api", "task", t.id, { keyId: c.keyId });
  if (input.status === "TODO") {
    await dispatch("task/approved", { taskId: t.id });
    await dispatch("webhook/emit", { workspaceId: c.workspaceId, event: "task.created", taskId: t.id });
  }
  return toTask(t);
}

export async function updateTask(c: KeyCtx, id: string, input: z.infer<typeof taskUpdateSchema>) {
  const t = await db.task.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!t) throw new HttpError(404, "Task not found");
  const { owner_email, owner_id, due_date, status: st, ...rest } = input;
  const ownerId = owner_id ?? (owner_email ? await memberByEmail(c.workspaceId, owner_email) : undefined);
  if (ownerId) await reassignTask(id, ownerId, c.actorId, "web");
  else if (owner_id === null || owner_email === null) await db.task.update({ where: { id }, data: { ownerId: null, ownerName: null, ownerEmail: null, needsReview: true } });
  const data: Prisma.TaskUpdateInput = { ...rest };
  if (due_date !== undefined) data.due = due_date ? new Date(`${resolveDueDate(due_date, new Date())}T17:00:00.000Z`) : null;
  if (Object.keys(data).length) await db.task.update({ where: { id }, data });
  if (st === "TODO" && t.status === "PENDING_REVIEW") await approveTask(id, c.actorId);
  else if (st === "REJECTED") await rejectTask(id, c.actorId);
  else if (st) await setStatus(id, st, c.actorId);
  else if (t.status !== "PENDING_REVIEW") await dispatch("task/updated", { taskId: id, fields: Object.keys(input) });
  await audit(c.workspaceId, c.actorId, "task.updated_api", "task", id, { keyId: c.keyId });
  return getTask(c, id);
}

export async function deleteTask(c: KeyCtx, id: string) {
  const t = await db.task.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!t) throw new HttpError(404, "Task not found");
  await db.task.delete({ where: { id } });
  await audit(c.workspaceId, c.actorId, "task.deleted_api", "task", id, { keyId: c.keyId });
  return { deleted: true };
}

const meetingSelect = { id: true, title: true, type: true, status: true, source: true, startedAt: true, summary: true, error: true, _count: { select: { tasks: true, decisions: true } } } satisfies Prisma.MeetingSelect;
const toMeeting = (m: Prisma.MeetingGetPayload<{ select: typeof meetingSelect }>) => ({
  id: m.id, title: m.title, type: m.type, status: m.status, source: m.source, started_at: m.startedAt.toISOString(), summary: m.summary, error: m.error,
  task_count: m._count.tasks, decision_count: m._count.decisions,
});

export async function listMeetings(c: KeyCtx, q: z.infer<typeof listSchema>) {
  const rows = await db.meeting.findMany({
    where: { workspaceId: c.workspaceId, ...(q.q ? { OR: [{ title: { contains: q.q, mode: "insensitive" } }, { summary: { contains: q.q, mode: "insensitive" } }] } : {}) },
    select: meetingSelect, orderBy: [{ startedAt: "desc" }, { id: "asc" }], take: q.limit + 1, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
  });
  const p = page(rows, q.limit);
  return { data: p.rows.map(toMeeting), has_more: p.has_more, next_cursor: p.next_cursor };
}

export async function getMeeting(c: KeyCtx, id: string) {
  const m = await db.meeting.findFirst({ where: { id, workspaceId: c.workspaceId }, include: { decisions: true, tasks: { include: taskInclude } } });
  if (!m) throw new HttpError(404, "Meeting not found");
  return {
    id: m.id, title: m.title, type: m.type, status: m.status, started_at: m.startedAt.toISOString(), summary: m.summary, error: m.error,
    open_questions: m.openQuestions, risks_or_blockers: m.risks,
    decisions: m.decisions.map((d) => ({ id: d.id, text: d.text, decided_by: d.decidedBy, timestamp: d.timestamp })),
    tasks: m.tasks.map(toTask),
  };
}

/** Submit a transcript; extraction runs in the background. Poll GET /meetings/{id} until status != PROCESSING. */
export async function createMeeting(c: KeyCtx, input: z.infer<typeof meetingCreateSchema>) {
  await assertMeetingQuota(c.workspaceId, c.plan);
  const segments = parseTranscript(input.transcript);
  if (!segments.length) throw new HttpError(422, "Transcript is empty");
  const m = await createMeetingFromSegments({ workspaceId: c.workspaceId, organizerId: c.actorId, title: input.title, type: input.type, segments, startedAt: input.started_at ? new Date(input.started_at) : new Date(), source: "TRANSCRIPT" });
  await audit(c.workspaceId, c.actorId, "meeting.created_api", "meeting", m.id, { keyId: c.keyId });
  return { id: m.id, status: m.status };
}

export async function listDecisions(c: KeyCtx, q: z.infer<typeof listSchema>) {
  const rows = await db.decision.findMany({
    where: { workspaceId: c.workspaceId, ...(q.q ? { text: { contains: q.q, mode: "insensitive" } } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: q.limit + 1, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
  });
  const p = page(rows, q.limit);
  return { data: p.rows.map((d) => ({ id: d.id, text: d.text, decided_by: d.decidedBy, meeting_id: d.meetingId, created_at: d.createdAt.toISOString() })), has_more: p.has_more, next_cursor: p.next_cursor };
}

export async function listMembers(c: KeyCtx) {
  const ms = await db.membership.findMany({ where: { workspaceId: c.workspaceId }, include: { user: true } });
  return { data: ms.map((m) => ({ id: m.userId, name: m.user.name, email: m.user.email, role: m.role })) };
}

export async function workspaceSummary(c: KeyCtx) {
  const now = new Date();
  const [open, overdue, pending, done] = await Promise.all([
    db.task.count({ where: { workspaceId: c.workspaceId, status: { in: ["TODO", "IN_PROGRESS"] } } }),
    db.task.count({ where: { workspaceId: c.workspaceId, status: { in: ["TODO", "IN_PROGRESS"] }, due: { lt: now } } }),
    db.task.count({ where: { workspaceId: c.workspaceId, status: "PENDING_REVIEW" } }),
    db.task.count({ where: { workspaceId: c.workspaceId, status: "DONE" } }),
  ]);
  return { open_tasks: open, overdue_tasks: overdue, awaiting_review: pending, completed_tasks: done };
}
