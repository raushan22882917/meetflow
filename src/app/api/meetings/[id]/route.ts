import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { startBot, stopBot } from "@/lib/bot";
import { audit } from "@/lib/audit";
import { buildAgenda } from "@/lib/agenda";

const patch = z.object({ botEnabled: z.boolean().optional(), title: z.string().min(1).max(200).optional(), type: z.string().max(50).optional(), botReply: z.enum(["off", "files", "any"]).nullable().optional(), botReplyNotes: z.string().max(600).nullable().optional() });

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!m) throw new HttpError(404, "Not found");
  const { botEnabled, ...rest } = patch.parse(await req.json());
  let botId = m.botId;
  let botProvider = m.botProvider;
  if (botEnabled === true && !botId) {
    if (!m.meetingUrl) throw new HttpError(400, "This meeting has no video link");
    ({ botId, botProvider } = await startBot({ meetingId: m.id, meetingUrl: m.meetingUrl, joinAt: m.scheduledAt, workspaceId: ctx.workspace.id }));
  }
  if (botEnabled === false && botId && m.status === "SCHEDULED") {
    await stopBot(m);
    botId = null;
    botProvider = null;
  }
  await db.meeting.update({ where: { id: m.id }, data: { ...rest, ...(botEnabled !== undefined ? { botEnabled, botId, botProvider } : {}) } });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.updated", "meeting", m.id, { botEnabled });
  return { ok: true };
});

/** Preview the agenda for this meeting's series. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!m?.seriesKey) throw new HttpError(404, "Not a recurring meeting");
  return buildAgenda(ctx.workspace.id, m.seriesKey, m.id);
});
