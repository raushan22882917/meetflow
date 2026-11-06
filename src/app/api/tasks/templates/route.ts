import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { taskPatchSchema } from "@/lib/task-update";

const templateData = taskPatchSchema.pick({ priority: true, statusKey: true, tags: true, props: true, body: true, checklist: true, project: true, recurrence: true }).extend({ title: z.string().max(300).optional() });
const post = z.object({ name: z.string().trim().min(1).max(80), data: templateData });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const b = post.parse(await req.json());
  if ((await db.taskTemplate.count({ where: { workspaceId: ctx.workspace.id } })) >= 50) throw new HttpError(422, "Up to 50 templates");
  const t = await db.taskTemplate.create({ data: { workspaceId: ctx.workspace.id, name: b.name, data: b.data as object } });
  return { ok: true, template: { id: t.id, name: t.name, data: b.data } };
});
