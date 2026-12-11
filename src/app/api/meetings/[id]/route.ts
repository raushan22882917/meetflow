import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { startBot, stopBot } from "@/lib/bot";
import { audit } from "@/lib/audit";
import { buildAgenda } from "@/lib/agenda";
import { cancelCalendarEvent, rescheduleCalendarEvent } from "@/lib/calendar";

const patch = z.object({
  botEnabled: z.boolean().optional(),
  title: z.string().min(1).max(200).optional(),
  type: z.string().max(50).optional(),
  scheduledAt: z.string().datetime().optional(),
  durationMin: z.number().int().min(15).max(480).optional(),
  botReply: z.enum(["off", "files", "any"]).nullable().optional(),
  botReplyNotes: z.string().max(600).nullable().optional(),
});

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!m) throw new HttpError(404, "Not found");
  const { botEnabled, scheduledAt, durationMin, ...rest } = patch.parse(await req.json());
  let botId = m.botId;
  let botProvider = m.botProvider;
  const parsedStart = scheduledAt ? new Date(scheduledAt) : null;
  if (parsedStart && m.calendarEventId) {
    const nextEnd = new Date(parsedStart.getTime() + (durationMin ?? 30) * 60_000);
    await rescheduleCalendarEvent(ctx.workspace.id, m.calendarEventId, parsedStart, nextEnd).catch((e) =>
      console.warn("[meeting.patch] calendar reschedule failed:", (e as Error).message),
    );
  }
  if (botEnabled === true && !botId) {
    if (!m.meetingUrl) throw new HttpError(400, "This meeting has no video link");
    ({ botId, botProvider } = await startBot({ meetingId: m.id, meetingUrl: m.meetingUrl, joinAt: parsedStart ?? m.scheduledAt, workspaceId: ctx.workspace.id }));
  }
  if (botEnabled === false && botId && m.status === "SCHEDULED") {
    await stopBot(m);
    botId = null;
    botProvider = null;
  }
  await db.meeting.update({
    where: { id: m.id },
    data: {
      ...rest,
      ...(parsedStart ? { scheduledAt: parsedStart, startedAt: parsedStart } : {}),
      ...(botEnabled !== undefined ? { botEnabled, botId, botProvider } : {}),
    },
  });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.updated", "meeting", m.id, { botEnabled, scheduledAt });
  return { ok: true };
});

export const DELETE = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!m) throw new HttpError(404, "Not found");
  if (m.botId && m.status === "SCHEDULED") await stopBot(m).catch(() => {});
  if (m.calendarEventId) {
    await cancelCalendarEvent(ctx.workspace.id, m.calendarEventId).catch((e) =>
      console.warn("[meeting.delete] calendar cancel failed:", (e as Error).message),
    );
  }
  await db.meeting.delete({ where: { id: m.id } });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.cancelled", "meeting", m.id);
  return { ok: true };
});

/** Preview the agenda for this meeting's series. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id } });
  if (!m?.seriesKey) throw new HttpError(404, "Not a recurring meeting");
  return buildAgenda(ctx.workspace.id, m.seriesKey, m.id);
});
