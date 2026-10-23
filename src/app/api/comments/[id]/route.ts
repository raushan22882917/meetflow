import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError, hasRole } from "@/lib/rbac";

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const c = await db.comment.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!c) throw new HttpError(404, "Not found");
  if (c.authorId !== ctx.user.id && !hasRole(ctx.role, "ADMIN")) throw new HttpError(403, "Only the author or an admin can delete this");
  await db.comment.delete({ where: { id: c.id } });
  return { ok: true };
});
