import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { runAutomations } from "@/lib/automations";
import { audit } from "@/lib/audit";

const patch = z.object({ enabled: z.boolean().optional(), name: z.string().trim().min(1).max(80).optional() });

async function load(id: string, workspaceId: string) {
  const a = await db.automation.findFirst({ where: { id, workspaceId } });
  if (!a) throw new HttpError(404, "Not found");
  return a;
}

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("ADMIN");
  const a = await load(params.id, ctx.workspace.id);
  await db.automation.update({ where: { id: a.id }, data: patch.parse(await req.json()) });
  return { ok: true };
});

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("ADMIN");
  const a = await load(params.id, ctx.workspace.id);
  await db.automation.delete({ where: { id: a.id } });
  await audit(ctx.workspace.id, ctx.user.id, "automation.deleted", "automation", a.id);
  return { ok: true };
});

/** Dry run against the most recent meeting: shows whether the conditions match without sending anything. */
export const POST = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("ADMIN");
  const a = await load(params.id, ctx.workspace.id);
  if (a.trigger === "task.created") {
    const t = await db.task.findFirst({ where: { workspaceId: ctx.workspace.id, status: { in: ["TODO", "IN_PROGRESS", "DONE"] } }, orderBy: { createdAt: "desc" }, select: { id: true } });
    if (!t) throw new HttpError(409, "No tasks to test against yet");
    return { results: await runAutomations(ctx.workspace.id, "task.created", { taskId: t.id }, { dryRun: true, only: a.id }) };
  }
  const m = await db.meeting.findFirst({ where: { workspaceId: ctx.workspace.id, status: { in: ["DONE", "REVIEW"] } }, orderBy: { startedAt: "desc" }, select: { id: true } });
  if (!m) throw new HttpError(409, "No processed meetings to test against yet");
  return { results: await runAutomations(ctx.workspace.id, "meeting.processed", { meetingId: m.id }, { dryRun: true, only: a.id }) };
});
