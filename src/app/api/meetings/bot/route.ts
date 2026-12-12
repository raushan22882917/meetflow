import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { startBot } from "@/lib/bot";
import { assertMeetingQuota } from "@/lib/meetings";
import { assertRecordingQuota } from "@/lib/usage";
import { audit } from "@/lib/audit";

const body = z.object({ meetingUrl: z.string().url().refine((u) => /zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com/.test(u), "Zoom, Google Meet or Teams link required"), title: z.string().min(1).max(200).default("Live meeting") });

/** Send the bot to a meeting that's happening now (paste a link). */
export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  await assertMeetingQuota(ctx.workspace.id, ctx.workspace.plan);
  const b = body.parse(await req.json());
  await assertRecordingQuota(ctx.workspace.id, ctx.workspace.plan);
  const key = b.meetingUrl.split("?")[0];
  const dupe = await db.meeting.findFirst({ where: { workspaceId: ctx.workspace.id, botEnabled: true, status: { in: ["SCHEDULED", "RECORDING"] }, meetingUrl: { startsWith: key }, createdAt: { gt: new Date(Date.now() - 6 * 3600_000) } }, select: { id: true } });
  if (dupe) return { id: dupe.id, existing: true }; // pressing the button twice must not send two bots into one call
  const id = crypto.randomUUID();
  const { botId, botProvider } = await startBot({ meetingId: id, meetingUrl: b.meetingUrl, workspaceId: ctx.workspace.id });
  // Recall starts immediately (RECORDING); a self-hosted worker picks the job up within seconds (SCHEDULED → RECORDING).
  const m = await db.meeting.create({ data: { id, workspaceId: ctx.workspace.id, organizerId: ctx.user.id, title: b.title, source: "BOT", status: botProvider === "self" ? "SCHEDULED" : "RECORDING", meetingUrl: b.meetingUrl, botId, botProvider, botEnabled: true, botReply: "files" } });
  await audit(ctx.workspace.id, ctx.user.id, "bot.dispatched", "meeting", m.id);
  return { id: m.id };
});
