import { db } from "./db";
import type { Prisma } from "@prisma/client";

export async function audit(
  workspaceId: string,
  actorId: string | null,
  action: string,
  entity?: string,
  entityId?: string,
  meta: Prisma.InputJsonValue = {},
) {
  await db.auditLog.create({ data: { workspaceId, actorId, action, entity, entityId, meta } }).catch(() => {});
}
