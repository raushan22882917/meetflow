import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const patch = z.object({ name: z.string().trim().min(1).max(80).optional(), description: z.string().max(500).nullable().optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), archived: z.boolean().optional() });

/** Rename (task labels follow), recolor, describe or archive a project. */
export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const p = await db.project.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!p) throw new HttpError(404, "Not found");
  const b = patch.parse(await req.json());
  if (b.name && b.name.toLowerCase() !== p.name.toLowerCase() && (await db.project.findFirst({ where: { workspaceId: ctx.workspace.id, name: { equals: b.name, mode: "insensitive" } } })))
    throw new HttpError(409, "A project with that name already exists");
  await db.project.update({ where: { id: p.id }, data: b });
  if (b.name && b.name !== p.name) await db.task.updateMany({ where: { workspaceId: ctx.workspace.id, project: p.name }, data: { project: b.name } });
  await audit(ctx.workspace.id, ctx.user.id, "project.updated", "project", p.id, { fields: Object.keys(b) });
  return { ok: true };
});
