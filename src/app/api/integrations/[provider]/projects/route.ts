import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { getAdapter } from "@/lib/integrations/registry";
import { adapterCtx } from "@/lib/integrations/store";

export const GET = handler(async (_req: Request, { params }: { params: { provider: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const i = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId: ctx.workspace.id, provider: params.provider } } });
  if (!i) throw new HttpError(404, "Not connected");
  const a = getAdapter(i.provider);
  return a.listProjects(await adapterCtx(i, a));
});
