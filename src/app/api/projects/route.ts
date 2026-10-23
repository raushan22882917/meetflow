import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { ensureProject } from "@/lib/projects";
import { audit } from "@/lib/audit";

const body = z.object({ name: z.string().trim().min(1).max(80) });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const { name } = body.parse(await req.json());
  const created = await ensureProject(ctx.workspace.id, name);
  if (!created) throw new HttpError(400, "Name required");
  await audit(ctx.workspace.id, ctx.user.id, "project.created", "project", created);
  return { ok: true, name: created };
});
