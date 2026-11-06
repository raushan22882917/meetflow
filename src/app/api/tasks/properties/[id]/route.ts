import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { optionSchema, PROP_TYPES } from "@/lib/task-db";

const patch = z.object({ name: z.string().trim().min(1).max(80).optional(), type: z.enum(PROP_TYPES).optional(), options: z.array(optionSchema).max(200).optional() });

async function load(id: string, ws: string) {
  const p = await db.taskProperty.findFirst({ where: { id, workspaceId: ws } });
  if (!p) throw new HttpError(404, "Property not found");
  return p;
}

/** Rename, change type, or edit the options of a custom property. Changing type clears values that no longer fit. */
export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const p = await load(params.id, ctx.workspace.id);
  const b = patch.parse(await req.json());
  await db.taskProperty.update({ where: { id: p.id }, data: b });
  if (b.type && b.type !== p.type) {
    // Values of the old type would be misread; clear them (Postgres jsonb key removal).
    await db.$executeRaw`UPDATE "Task" SET props = props - ${p.id} WHERE "workspaceId" = ${ctx.workspace.id} AND props ? ${p.id}`;
  }
  return { ok: true };
});

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const p = await load(params.id, ctx.workspace.id);
  await db.taskProperty.delete({ where: { id: p.id } });
  await db.$executeRaw`UPDATE "Task" SET props = props - ${p.id} WHERE "workspaceId" = ${ctx.workspace.id} AND props ? ${p.id}`;
  return { ok: true };
});
