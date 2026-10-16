import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { startBot } from "@/lib/bot";
import { assertMeetingQuota } from "@/lib/meetings";
import { audit } from "@/lib/audit";

const body = z.object({ meetingUrl: z.string().url().refine((u) => /zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com/.test(u), "Zoom, Google Meet or Teams link required"), title: z.string().min(1).max(200).default("Live meeting") });

/** Send the bot to a meeting that's happening now (paste a link). */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  await assertMeetingQuota(ctx.workspace.id, ctx.workspace.plan);
  const b = body.parse(await req.json());
  const id = crypto.randomUUID();
  const { botId, botProvider } = await startBot({ meetingId: id, meetingUrl: b.meetingUrl, workspaceId: ctx.workspace.id });
  // Recall starts immediately (RECORDING); a self-hosted worker picks the job up within seconds (SCHEDULED → RECORDING).
  const m = await db.meeting.create({ data: { id, workspaceId: ctx.workspace.id, organizerId: ctx.user.id, title: b.title, source: "BOT", status: botProvider === "self" ? "SCHEDULED" : "RECORDING", meetingUrl: b.meetingUrl, botId, botProvider, botEnabled: true } });
  await audit(ctx.workspace.id, ctx.user.id, "bot.dispatched", "meeting", m.id);
  return { id: m.id };
});
