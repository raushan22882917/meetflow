import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";

export const GET = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  const rows = await db.notification.findMany({ where: { userId: ctx.user.id, workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return { notifications: rows, unread: rows.filter((r) => !r.readAt).length };
});

/** Mark one notification (or all) as read. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const { id } = z.object({ id: z.string().optional() }).parse(await req.json().catch(() => ({})));
  await db.notification.updateMany({ where: { userId: ctx.user.id, readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
  return { ok: true };
});
