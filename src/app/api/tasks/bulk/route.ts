import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { approveTask, reassignTask, rejectTask } from "@/lib/tasks";
import { audit } from "@/lib/audit";
import { applyTaskPatch, loadTaskSchema, restoreSnapshots, rowInclude, snapshot, taskPatchSchema, toRow } from "@/lib/task-update";
import type { Prisma } from "@prisma/client";

const body = z.object({
  ids: z.array(z.string()).max(500).default([]),
  action: z.enum(["approve", "reject", "delete", "assign", "update", "duplicate", "restore"]),
  ownerId: z.string().optional(),
  patch: taskPatchSchema.optional(), // update: same patch for every id
  items: z.array(z.object({ id: z.string(), patch: taskPatchSchema })).max(500).optional(), // update: one patch per id (used by undo)
  snapshots: z.array(z.record(z.string(), z.unknown())).max(500).optional(), // restore (undo delete)
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const b = body.parse(await req.json());
  const ws = ctx.workspace.id;
  const actor = { workspaceId: ws, userId: ctx.user.id };

  if (b.action === "restore") {
    const n = await restoreSnapshots(ws, b.snapshots ?? []);
    await audit(ws, ctx.user.id, "task.restored", "task", undefined, { count: n });
    return { ok: true, count: n };
  }
  if (b.action === "update") {
    const items = b.items ?? b.ids.map((id) => ({ id, patch: b.patch ?? {} }));
    const tasks = await db.task.findMany({ where: { id: { in: items.map((i) => i.id) }, workspaceId: ws } });
    const schema = await loadTaskSchema(ws);
    const rows = [];
    for (const it of items) {
      const t = tasks.find((x) => x.id === it.id);
      if (t) rows.push(toRow(await applyTaskPatch(actor, t, it.patch, schema)));
    }
    return { ok: true, count: rows.length, rows };
  }

  const tasks = await db.task.findMany({ where: { id: { in: b.ids }, workspaceId: ws } });
  if (b.action === "duplicate") {
    const rows = [];
    for (const t of tasks) {
      const { id: _id, createdAt: _c, updatedAt: _u, completedAt: _d, recurringFromId: _r, externalRefs: _e, ...rest } = t;
      const copy = await db.task.create({
        data: { ...rest, body: (t.body ?? undefined) as Prisma.InputJsonValue | undefined, assigneeIds: t.assigneeIds as Prisma.InputJsonValue, tags: t.tags as Prisma.InputJsonValue, props: t.props as Prisma.InputJsonValue, checklist: t.checklist as Prisma.InputJsonValue, sortOrder: t.sortOrder + 0.001, createdById: ctx.user.id, updatedById: ctx.user.id },
        include: rowInclude,
      });
      await audit(ws, ctx.user.id, "task.duplicated", "task", copy.id, { from: t.id });
      rows.push(toRow(copy));
    }
    return { ok: true, count: rows.length, rows };
  }
  if (b.action === "delete") {
    const snapshots = tasks.map(snapshot);
    await db.task.deleteMany({ where: { id: { in: tasks.map((t) => t.id) } } });
    for (const t of tasks) await audit(ws, ctx.user.id, "task.deleted", "task", t.id, { title: t.title });
    return { ok: true, count: tasks.length, snapshots };
  }
  for (const t of tasks) {
    if (b.action === "approve") await approveTask(t.id, ctx.user.id);
    else if (b.action === "reject") await rejectTask(t.id, ctx.user.id);
    else if (b.action === "assign" && b.ownerId) await reassignTask(t.id, b.ownerId, ctx.user.id);
  }
  return { ok: true, count: tasks.length };
});
