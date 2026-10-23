import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { approveTask, reassignTask, rejectTask, setStatus } from "@/lib/tasks";
import { dispatch } from "@/lib/jobs";
import { ensureProject } from "@/lib/projects";
import { audit } from "@/lib/audit";

const patch = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(5000).nullable().optional(),
  ownerId: z.string().nullable().optional(),
  due: z.string().nullable().optional(), // YYYY-MM-DD or ISO
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  project: z.string().max(200).nullable().optional(),
  recurrence: z.enum(["daily", "weekly", "monthly"]).nullable().optional(),
  status: z.enum(["PENDING_REVIEW", "TODO", "IN_PROGRESS", "DONE", "REJECTED"]).optional(),
});

async function load(id: string, workspaceId: string) {
  const t = await db.task.findFirst({ where: { id, workspaceId } });
  if (!t) throw new HttpError(404, "Not found");
  return t;
}

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const t = await load(params.id, ctx.workspace.id);
  const b = patch.parse(await req.json());
  const { ownerId, due, status, ...rest } = b;
  if (rest.project) rest.project = await ensureProject(ctx.workspace.id, rest.project);
  if (ownerId) await reassignTask(t.id, ownerId, ctx.user.id);
  else if (ownerId === null) await db.task.update({ where: { id: t.id }, data: { ownerId: null, ownerName: null, ownerEmail: null, needsReview: true } });
  const data: Record<string, unknown> = { ...rest };
  if (due !== undefined) {
    data.due = due ? new Date(due.length === 10 ? `${due}T17:00:00.000Z` : due) : null;
    if (!due) data.needsReview = true;
  }
  if (Object.keys(data).length) await db.task.update({ where: { id: t.id }, data });
  if (status === "TODO" && t.status === "PENDING_REVIEW") await approveTask(t.id, ctx.user.id);
  else if (status === "REJECTED") await rejectTask(t.id, ctx.user.id);
  else if (status) await setStatus(t.id, status, ctx.user.id);
  else if (t.status !== "PENDING_REVIEW") await dispatch("task/updated", { taskId: t.id, fields: Object.keys(b) });
  await audit(ctx.workspace.id, ctx.user.id, "task.edited", "task", t.id, { fields: Object.keys(b) });
  return { ok: true };
});

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const t = await load(params.id, ctx.workspace.id);
  await db.task.delete({ where: { id: t.id } });
  await audit(ctx.workspace.id, ctx.user.id, "task.deleted", "task", t.id);
  return { ok: true };
});
