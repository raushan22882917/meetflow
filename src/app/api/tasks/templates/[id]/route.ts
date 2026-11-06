import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const t = await db.taskTemplate.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!t) throw new HttpError(404, "Template not found");
  await db.taskTemplate.delete({ where: { id: t.id } });
  return { ok: true };
});
