import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { syncCalendars } from "@/lib/calendar";

/** "Sync now": pull this workspace's calendar immediately instead of waiting for the 10-minute sweep. */
export const POST = handler(async () => {
  const ctx = await apiCtx("MEMBER");
  const r = await syncCalendars(fetch, ctx.workspace.id);
  const connected = await db.integration.count({ where: { workspaceId: ctx.workspace.id, kind: "CALENDAR" } });
  return { ok: true, connected, ...r };
});
