import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { forgetKnowledge } from "@/lib/knowledge";
import { audit } from "@/lib/audit";

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const r = await db.knowledgeDoc.deleteMany({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!r.count) throw new HttpError(404, "File not found");
  forgetKnowledge(ctx.workspace.id);
  await audit(ctx.workspace.id, ctx.user.id, "knowledge.removed", "knowledge", params.id);
  return { ok: true };
});
