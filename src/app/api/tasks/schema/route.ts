import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { GROUPS, optionSchema, statusesSchema } from "@/lib/task-db";

const patch = z.object({ statuses: statusesSchema.optional(), tags: z.array(optionSchema).max(200).optional() });

/** Workspace task settings: status options (each in a To-do / In progress / Complete group) and tag options. */
export const PATCH = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const b = patch.parse(await req.json());
  if (b.statuses) {
    for (const g of GROUPS) if (!b.statuses.some((s) => s.group === g)) throw new HttpError(422, "Keep at least one status in each group");
    if (new Set(b.statuses.map((s) => s.id)).size !== b.statuses.length) throw new HttpError(422, "Duplicate status");
  }
  const data = { ...(b.statuses ? { statuses: b.statuses } : {}), ...(b.tags ? { tags: b.tags } : {}) };
  await db.taskDatabase.upsert({ where: { workspaceId: ctx.workspace.id }, create: { workspaceId: ctx.workspace.id, ...data }, update: data });
  return { ok: true };
});
