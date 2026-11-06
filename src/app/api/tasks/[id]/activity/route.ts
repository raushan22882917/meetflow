import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

/** History of one task: who created, edited, moved, assigned and commented on it. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const t = await db.task.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, select: { id: true } });
  if (!t) throw new HttpError(404, "Not found");
  const logs = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id, entity: "task", entityId: t.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const actors = await db.user.findMany({ where: { id: { in: [...new Set(logs.map((l) => l.actorId).filter(Boolean) as string[])] } }, select: { id: true, name: true, email: true } });
  return {
    activity: logs.map((l) => ({ id: l.id, action: l.action, meta: l.meta, createdAt: l.createdAt, actor: actors.find((a) => a.id === l.actorId)?.name ?? actors.find((a) => a.id === l.actorId)?.email ?? (l.actorId ? "Someone" : "Notemaker") })),
  };
});
