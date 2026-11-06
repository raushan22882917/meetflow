import { z } from "zod";
import { Prisma, type Task } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./rbac";
import { audit } from "./audit";
import { dispatch } from "./jobs";
import { ensureProject } from "./projects";
import { approveTask, reassignTask, rejectTask, setStatus } from "./tasks";
import { blocksSchema, blocksToMarkdown, type Block } from "./blocks";
import { coerceValue, normalizeOptions, normalizeStatuses, PROP_TYPES, type ChecklistItem, type CustomType, type Option, type Row, type StatusOption } from "./task-db";
import { notifyUser } from "./notify-inbox";

/** Everything the task database UI can change on a task (PATCH /api/tasks/[id], bulk update, create). */
export const taskPatchSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(5000).nullable().optional(),
  ownerId: z.string().nullable().optional(),
  assigneeIds: z.array(z.string().max(60)).max(20).optional(),
  due: z.string().max(40).nullable().optional(), // YYYY-MM-DD (all day) or ISO with time
  startAt: z.string().max(40).nullable().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  project: z.string().max(200).nullable().optional(),
  recurrence: z.enum(["daily", "weekly", "monthly"]).nullable().optional(),
  status: z.enum(["PENDING_REVIEW", "TODO", "IN_PROGRESS", "DONE", "REJECTED"]).optional(),
  statusKey: z.string().max(60).optional(),
  tags: z.array(z.string().max(60)).max(50).optional(),
  props: z.record(z.string().max(60), z.unknown()).optional(),
  body: blocksSchema.nullable().optional(),
  checklist: z.array(z.object({ id: z.string().max(40), text: z.string().max(500), done: z.boolean() })).max(200).optional(),
  parentId: z.string().max(60).nullable().optional(),
  sortOrder: z.number().finite().optional(),
  meetingId: z.string().max(60).nullable().optional(),
});
export type TaskPatch = z.infer<typeof taskPatchSchema>;

export type TaskSchema = { statuses: StatusOption[]; tags: Option[]; properties: { id: string; name: string; type: CustomType; options: Option[]; position: number }[] };

export async function loadTaskSchema(workspaceId: string): Promise<TaskSchema> {
  const [dbRow, props] = await Promise.all([
    db.taskDatabase.findUnique({ where: { workspaceId } }),
    db.taskProperty.findMany({ where: { workspaceId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
  ]);
  return {
    statuses: normalizeStatuses(dbRow?.statuses),
    tags: normalizeOptions(dbRow?.tags),
    properties: props.filter((p) => (PROP_TYPES as readonly string[]).includes(p.type)).map((p) => ({ id: p.id, name: p.name, type: p.type as CustomType, options: normalizeOptions(p.options), position: p.position })),
  };
}

const toDate = (s: string) => {
  const d = new Date(s.length === 10 ? `${s}T17:00:00.000Z` : s);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, "Invalid date");
  return d;
};

type Change = { field: string; from: unknown; to: unknown };
const QUIET = new Set(["body", "sortOrder", "checklist"]); // edited constantly; not written to the activity log one keystroke at a time

/** Apply a patch to one task: validates against the workspace, keeps integrations in sync (status/owner go through lib/tasks), and logs the activity. */
export async function applyTaskPatch(ctx: { workspaceId: string; userId: string }, t: Task, b: TaskPatch, schema?: TaskSchema, opts: { silent?: boolean } = {}) {
  const s = schema ?? (await loadTaskSchema(ctx.workspaceId));
  const data: Prisma.TaskUncheckedUpdateInput = { updatedById: ctx.userId };
  const changes: Change[] = [];
  const note = (field: string, from: unknown, to: unknown) => { if (JSON.stringify(from) !== JSON.stringify(to)) changes.push({ field, from, to }); };

  if (b.title !== undefined) { data.title = b.title; note("title", t.title, b.title); }
  if (b.description !== undefined) { data.description = b.description; note("description", null, null); }
  if (b.priority) { data.priority = b.priority; note("priority", t.priority, b.priority); }
  if (b.recurrence !== undefined) { data.recurrence = b.recurrence; note("recurrence", t.recurrence, b.recurrence); }
  if (b.project !== undefined) { const p = b.project ? await ensureProject(ctx.workspaceId, b.project) : null; data.project = p; note("project", t.project, p); }
  if (b.sortOrder !== undefined) data.sortOrder = b.sortOrder;
  if (b.due !== undefined) {
    data.due = b.due ? toDate(b.due) : null;
    data.dueHasTime = !!b.due && b.due.length > 10;
    if (!b.due) { data.needsReview = t.status === "PENDING_REVIEW" ? true : t.needsReview; data.startAt = null; }
    note("due", t.due?.toISOString() ?? null, (data.due as Date | null)?.toISOString() ?? null);
  }
  if (b.startAt !== undefined) { data.startAt = b.startAt ? toDate(b.startAt) : null; note("start", t.startAt?.toISOString() ?? null, (data.startAt as Date | null)?.toISOString() ?? null); }
  if (b.tags) { const ok = b.tags.filter((id) => s.tags.some((o) => o.id === id)); data.tags = ok; note("tags", t.tags, ok); }
  if (b.checklist) data.checklist = b.checklist as ChecklistItem[];
  if (b.body !== undefined) {
    data.body = b.body === null ? Prisma.DbNull : (b.body as Prisma.InputJsonValue);
    const md = b.body ? blocksToMarkdown(b.body as Block[]).trim() : "";
    data.description = md ? md.slice(0, 5000) : null;
  }
  if (b.meetingId !== undefined) {
    if (b.meetingId && !(await db.meeting.findFirst({ where: { id: b.meetingId, workspaceId: ctx.workspaceId }, select: { id: true } }))) throw new HttpError(422, "Meeting not found");
    data.meetingId = b.meetingId; note("meeting", t.meetingId, b.meetingId);
  }
  if (b.parentId !== undefined) {
    if (b.parentId) {
      if (b.parentId === t.id) throw new HttpError(422, "A task can't be its own sub-task");
      let cur: string | null = b.parentId;
      for (let i = 0; cur && i < 20; i++) {
        const p: { id: string; parentId: string | null } | null = await db.task.findFirst({ where: { id: cur, workspaceId: ctx.workspaceId }, select: { id: true, parentId: true } });
        if (!p) throw new HttpError(422, "Parent task not found");
        if (p.parentId === t.id) throw new HttpError(422, "That would make a loop of sub-tasks");
        cur = p.parentId;
      }
    }
    data.parentId = b.parentId; note("parent", t.parentId, b.parentId);
  }
  if (b.props) {
    const cur = (t.props ?? {}) as Record<string, unknown>;
    const next = { ...cur };
    for (const [id, v] of Object.entries(b.props)) {
      const def = s.properties.find((p) => p.id === id);
      if (!def) continue;
      let val = coerceValue(def.type, v, def.options);
      if (def.type === "person" && Array.isArray(val) && val.length) {
        const ok = await db.membership.findMany({ where: { workspaceId: ctx.workspaceId, userId: { in: val as string[] } }, select: { userId: true } });
        val = (val as string[]).filter((x) => ok.some((m) => m.userId === x));
      }
      next[id] = val;
      note(def.name, cur[id] ?? null, val);
    }
    data.props = next as Prisma.InputJsonValue;
  }

  // Assignees: the first one is the owner (what reminders and integrations use); the rest are extra assignees.
  let newOwner: string | null | undefined;
  if (b.assigneeIds) {
    const ids = [...new Set(b.assigneeIds)];
    const ok = ids.length ? await db.membership.findMany({ where: { workspaceId: ctx.workspaceId, userId: { in: ids } }, select: { userId: true } }) : [];
    const valid = ids.filter((id) => ok.some((m) => m.userId === id));
    newOwner = valid[0] ?? null;
    data.assigneeIds = valid.slice(1);
    const before = [t.ownerId, ...((t.assigneeIds as string[]) ?? [])].filter(Boolean);
    note("assignees", before, valid);
    for (const id of valid.filter((x) => !before.includes(x) && x !== ctx.userId)) {
      await notifyUser({ workspaceId: ctx.workspaceId, userId: id, type: "assigned", text: `You were assigned: ${b.title ?? t.title}`, href: `/tasks?open=${t.id}` }).catch(() => {});
    }
  } else if (b.ownerId !== undefined) {
    newOwner = b.ownerId;
    note("assignees", t.ownerId ? [t.ownerId] : [], b.ownerId ? [b.ownerId] : []);
  }

  // Status: a custom option sets its group as the real status.
  let newStatus: Task["status"] | undefined = b.status;
  if (b.statusKey) {
    const o = s.statuses.find((x) => x.id === b.statusKey);
    if (!o) throw new HttpError(422, "Unknown status");
    data.statusKey = o.id;
    newStatus = o.group;
    const prev = s.statuses.find((x) => x.id === t.statusKey && x.group === t.status) ?? s.statuses.find((x) => x.id === t.status);
    note("status", prev?.name ?? t.status, o.name);
  } else if (b.status) { data.statusKey = null; note("status", t.status, b.status); }

  await db.task.update({ where: { id: t.id }, data });
  if (newOwner) { if (newOwner !== t.ownerId) await reassignTask(t.id, newOwner, ctx.userId); }
  else if (newOwner === null && t.ownerId) await db.task.update({ where: { id: t.id }, data: { ownerId: null, ownerName: null, ownerEmail: null } });

  if (newStatus && newStatus !== t.status) {
    if (newStatus === "TODO" && t.status === "PENDING_REVIEW") await approveTask(t.id, ctx.userId);
    else if (newStatus === "REJECTED") await rejectTask(t.id, ctx.userId);
    else await setStatus(t.id, newStatus, ctx.userId);
  } else {
    const loud = Object.keys(b).filter((k) => !QUIET.has(k) && !["statusKey", "status", "assigneeIds", "ownerId"].includes(k));
    if (loud.length && t.status !== "PENDING_REVIEW") await dispatch("task/updated", { taskId: t.id, fields: loud });
  }
  const logged = changes.filter((c) => !QUIET.has(c.field));
  if (!opts.silent && logged.length) await audit(ctx.workspaceId, ctx.userId, "task.edited", "task", t.id, { fields: logged.map((c) => c.field), changes: logged.slice(0, 20) } as Prisma.InputJsonValue);
  return db.task.findUniqueOrThrow({ where: { id: t.id }, include: rowInclude });
}

export const rowInclude = { meeting: { select: { title: true } }, links: { select: { provider: true, url: true }, take: 1 } } satisfies Prisma.TaskInclude;
type RowTask = Prisma.TaskGetPayload<{ include: typeof rowInclude }>;

/** DB task -> browser row. */
export function toRow(t: RowTask, comments = 0): Row {
  return {
    id: t.id, title: t.title, status: t.status, statusKey: t.statusKey, priority: t.priority,
    ownerId: t.ownerId, ownerName: t.ownerName, assigneeIds: Array.isArray(t.assigneeIds) ? (t.assigneeIds as string[]) : [],
    due: t.due?.toISOString() ?? null, startAt: t.startAt?.toISOString() ?? null, dueHasTime: t.dueHasTime,
    tags: Array.isArray(t.tags) ? (t.tags as string[]) : [], project: t.project, meetingId: t.meetingId, meetingTitle: t.meeting?.title ?? null,
    recurrence: t.recurrence, props: (t.props && typeof t.props === "object" && !Array.isArray(t.props) ? t.props : {}) as Record<string, unknown>,
    parentId: t.parentId, sortOrder: t.sortOrder,
    createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString(), createdById: t.createdById, updatedById: t.updatedById,
    checklist: Array.isArray(t.checklist) ? (t.checklist as ChecklistItem[]) : [], link: t.links[0] ? { provider: t.links[0].provider, url: t.links[0].url } : null,
    description: t.description, sourceQuote: t.sourceQuote, hasBody: Array.isArray(t.body) && (t.body as unknown[]).length > 0, comments,
  };
}

/** A full copy of a task (JSON), for undoing a delete. */
export const snapshot = (t: Task) => JSON.parse(JSON.stringify(t)) as Record<string, unknown>;
const DATE_FIELDS = ["due", "startAt", "snoozedUntil", "completedAt", "createdAt"] as const;

/** Re-create deleted tasks from snapshots (same ids, so links in comments and the inbox still work). Skips ids that exist. */
export async function restoreSnapshots(workspaceId: string, snaps: Record<string, unknown>[]) {
  let n = 0;
  // Parents first, so a sub-task's parent exists.
  const sorted = [...snaps].sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0));
  for (const raw of sorted) {
    if (raw.workspaceId !== workspaceId || typeof raw.id !== "string") continue;
    if (await db.task.findUnique({ where: { id: raw.id }, select: { id: true } })) continue;
    const { updatedAt: _u, ...rest } = raw;
    const data = { ...rest } as Record<string, unknown>;
    for (const f of DATE_FIELDS) data[f] = data[f] ? new Date(String(data[f])) : null;
    if (!data.createdAt) delete data.createdAt;
    if (data.body === null) data.body = Prisma.DbNull;
    if (data.meetingId && !(await db.meeting.findUnique({ where: { id: String(data.meetingId) }, select: { id: true } }))) data.meetingId = null;
    if (data.ownerId && !(await db.user.findUnique({ where: { id: String(data.ownerId) }, select: { id: true } }))) data.ownerId = null;
    await db.task.create({ data: data as Prisma.TaskUncheckedCreateInput });
    n++;
  }
  return n;
}
