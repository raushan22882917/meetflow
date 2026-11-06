import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { applyTaskPatch, rowInclude, snapshot, taskPatchSchema, toRow } from "@/lib/task-update";
import { markdownToBlocks } from "@/lib/blocks";

async function load(id: string, workspaceId: string) {
  const t = await db.task.findFirst({ where: { id, workspaceId } });
  if (!t) throw new HttpError(404, "Not found");
  return t;
}

/** One task with its page body (blocks). Old tasks without a body get one made from their description. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const t = await db.task.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, include: rowInclude });
  if (!t) throw new HttpError(404, "Not found");
  const comments = await db.comment.count({ where: { workspaceId: ctx.workspace.id, taskId: t.id } });
  const body = Array.isArray(t.body) && t.body.length ? t.body : t.description ? markdownToBlocks(t.description) : null;
  return { row: toRow(t, comments), body };
});

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const t = await load(params.id, ctx.workspace.id);
  const b = taskPatchSchema.parse(await req.json());
  const updated = await applyTaskPatch({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, t, b);
  return { ok: true, row: toRow(updated) };
});

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const t = await load(params.id, ctx.workspace.id);
  await db.task.delete({ where: { id: t.id } });
  await audit(ctx.workspace.id, ctx.user.id, "task.deleted", "task", t.id, { title: t.title });
  return { ok: true, snapshot: snapshot(t) };
});
