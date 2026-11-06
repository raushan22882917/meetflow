import { handler } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { z } from "zod";
import { db } from "@/lib/db";
import { createTask, taskCreateSchema } from "@/lib/service";
import { ensureProject } from "@/lib/projects";
import { isRule } from "@/lib/recurrence";
import { applyTaskPatch, loadTaskSchema, taskPatchSchema, toRow } from "@/lib/task-update";
import { HttpError } from "@/lib/rbac";

const extra = taskPatchSchema.omit({ title: true }).extend({ templateId: z.string().max(60).optional() });

// Manual task creation from the web app (no meeting or external tool needed). Accepts every task-database field, and a template to start from.
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const raw = await req.json();
  const recurrence = z.enum(["daily", "weekly", "monthly"]).nullish().parse(raw?.recurrence);
  const { templateId, ...more } = extra.parse({ ...raw, recurrence: undefined, project: undefined, priority: undefined, description: undefined });
  let tpl: Record<string, unknown> = {};
  if (templateId) {
    const t = await db.taskTemplate.findFirst({ where: { id: templateId, workspaceId: ctx.workspace.id } });
    if (!t) throw new HttpError(404, "Template not found");
    tpl = (t.data ?? {}) as Record<string, unknown>;
  }
  const input = taskCreateSchema.parse({ ...raw, title: raw?.title || tpl.title || "Untitled", priority: raw?.priority ?? tpl.priority ?? "MEDIUM", project: raw?.project ?? tpl.project ?? null });
  input.project = await ensureProject(ctx.workspace.id, input.project);
  const task = await createTask({ workspaceId: ctx.workspace.id, plan: ctx.workspace.plan, keyId: "web", scopes: [], actorId: ctx.user.id }, input);
  const rule = recurrence ?? (tpl.recurrence as string | undefined);
  await db.task.update({ where: { id: task.id }, data: { createdById: ctx.user.id, updatedById: ctx.user.id, ...(rule && isRule(rule) ? { recurrence: rule } : {}) } });
  const fromTpl = taskPatchSchema.pick({ statusKey: true, tags: true, props: true, body: true, checklist: true }).safeParse(tpl);
  const patch = { ...(fromTpl.success ? fromTpl.data : {}), ...Object.fromEntries(Object.entries(more).filter(([, v]) => v !== undefined)) };
  if (patch.checklist) patch.checklist = patch.checklist.map((c) => ({ ...c, done: false }));
  const fresh = await db.task.findUniqueOrThrow({ where: { id: task.id } });
  const schema = Object.keys(patch).length ? await loadTaskSchema(ctx.workspace.id) : undefined;
  const row = await applyTaskPatch({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, fresh, patch, schema, { silent: true });
  return { ok: true, id: task.id, row: toRow(row) };
});
