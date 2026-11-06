import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { normalizeConfig, VIEW_TYPES, viewConfigSchema, type ViewType } from "@/lib/task-db";
import type { Prisma } from "@prisma/client";

const patch = z.object({ name: z.string().trim().min(1).max(80).optional(), type: z.enum(VIEW_TYPES).optional(), config: viewConfigSchema.optional() });

async function load(id: string, ws: string) {
  const v = await db.taskView.findFirst({ where: { id, workspaceId: ws } });
  if (!v) throw new HttpError(404, "View not found");
  return v;
}

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const v = await load(params.id, ctx.workspace.id);
  const b = patch.parse(await req.json());
  const type = (b.type ?? v.type) as ViewType;
  const config = b.config ? normalizeConfig({ ...(v.config as object), ...b.config }, type) : undefined;
  await db.taskView.update({ where: { id: v.id }, data: { name: b.name, type: b.type, ...(config ? { config: config as unknown as Prisma.InputJsonValue } : {}) } });
  return { ok: true };
});

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const v = await load(params.id, ctx.workspace.id);
  if ((await db.taskView.count({ where: { workspaceId: ctx.workspace.id } })) <= 1) throw new HttpError(422, "Keep at least one view");
  await db.taskView.delete({ where: { id: v.id } });
  return { ok: true };
});
