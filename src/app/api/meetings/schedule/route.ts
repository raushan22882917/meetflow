import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { startBot, botProvider } from "@/lib/bot";
import { assertRecordingQuota } from "@/lib/usage";
import { audit } from "@/lib/audit";

const LINK = /zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com/;
const body = z.object({
  title: z.string().trim().min(1).max(200),
  scheduledAt: z.string().datetime(),
  meetingUrl: z.string().url().refine((u) => LINK.test(u), "Zoom, Google Meet or Teams link required").optional().or(z.literal("")),
  type: z.string().max(50).default("general"),
  botEnabled: z.boolean().default(true),
  botReply: z.enum(["off", "files", "any"]).nullable().optional(),
  botReplyNotes: z.string().max(600).nullable().optional(),
});

/** Put a meeting on the calendar from inside Notemaker. With a video link and the bot on, the bot joins at the start time. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  const b = body.parse(await req.json());
  const when = new Date(b.scheduledAt);
  if (when.getTime() < Date.now() - 6 * 3600_000) throw new HttpError(400, "That time is in the past. To add a meeting that already happened, paste its transcript or upload the recording.");
  const url = b.meetingUrl || null;
  const bot = !!url && b.botEnabled;
  if (bot) {
    if (!botProvider()) throw new HttpError(501, "The meeting bot is not set up on this server yet");
    await assertRecordingQuota(ctx.workspace.id, ctx.workspace.plan);
  }
  const id = crypto.randomUUID();
  const started = bot ? await startBot({ meetingId: id, meetingUrl: url!, joinAt: when, workspaceId: ctx.workspace.id }) : { botId: null, botProvider: null };
  const m = await db.meeting.create({
    data: { id, workspaceId: ctx.workspace.id, organizerId: ctx.user.id, title: b.title, type: b.type, source: "BOT", status: "SCHEDULED", scheduledAt: when, startedAt: when, meetingUrl: url, botEnabled: bot, botReply: b.botReply ?? null, botReplyNotes: b.botReplyNotes?.trim() || null, botId: started.botId, botProvider: started.botProvider },
  });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.scheduled", "meeting", m.id, { bot });
  return { id: m.id, bot };
});
