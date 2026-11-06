import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { optionSchema, PROP_TYPES } from "@/lib/task-db";

const post = z.object({ name: z.string().trim().min(1).max(80), type: z.enum(PROP_TYPES), options: z.array(optionSchema).max(200).optional() });

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const b = post.parse(await req.json());
  if ((await db.taskProperty.count({ where: { workspaceId: ctx.workspace.id } })) >= 50) throw new HttpError(422, "Up to 50 custom properties");
  const last = await db.taskProperty.findFirst({ where: { workspaceId: ctx.workspace.id }, orderBy: { position: "desc" } });
  const p = await db.taskProperty.create({ data: { workspaceId: ctx.workspace.id, name: b.name, type: b.type, options: b.options ?? [], position: (last?.position ?? 0) + 1 } });
  return { ok: true, property: { id: p.id, name: p.name, type: p.type, options: b.options ?? [], position: p.position } };
});
