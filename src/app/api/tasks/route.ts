import { handler } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { z } from "zod";
import { db } from "@/lib/db";
import { createTask, taskCreateSchema } from "@/lib/service";
import { ensureProject } from "@/lib/projects";
import { isRule } from "@/lib/recurrence";

// Manual task creation from the web app (no meeting or external tool needed).
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const raw = await req.json();
  const recurrence = z.enum(["daily", "weekly", "monthly"]).nullish().parse(raw?.recurrence);
  const input = taskCreateSchema.parse(raw);
  input.project = await ensureProject(ctx.workspace.id, input.project);
  const task = await createTask({ workspaceId: ctx.workspace.id, plan: ctx.workspace.plan, keyId: "web", scopes: [], actorId: ctx.user.id }, input);
  if (recurrence && isRule(recurrence)) await db.task.update({ where: { id: task.id }, data: { recurrence } });
  return { ok: true, id: task.id };
});
