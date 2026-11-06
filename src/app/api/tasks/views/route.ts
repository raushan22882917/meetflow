import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { normalizeConfig, VIEW_TYPES, viewConfigSchema } from "@/lib/task-db";
import type { Prisma } from "@prisma/client";

const post = z.object({ name: z.string().trim().min(1).max(80), type: z.enum(VIEW_TYPES), config: viewConfigSchema.optional() });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const b = post.parse(await req.json());
  const last = await db.taskView.findFirst({ where: { workspaceId: ctx.workspace.id }, orderBy: { position: "desc" } });
  const v = await db.taskView.create({ data: { workspaceId: ctx.workspace.id, name: b.name, type: b.type, config: normalizeConfig(b.config, b.type) as unknown as Prisma.InputJsonValue, position: (last?.position ?? 0) + 1, createdById: ctx.user.id } });
  return { ok: true, view: { id: v.id, name: v.name, type: v.type, position: v.position, config: normalizeConfig(v.config, b.type) } };
});

/** Reorder tabs: ids in the new order. */
export const PUT = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const { ids } = z.object({ ids: z.array(z.string()).max(100) }).parse(await req.json());
  await Promise.all(ids.map((id, i) => db.taskView.updateMany({ where: { id, workspaceId: ctx.workspace.id }, data: { position: i } })));
  return { ok: true };
});
