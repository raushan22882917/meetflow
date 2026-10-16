import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { HttpError } from "@/lib/rbac";
import { saveTranscript } from "@/lib/meetings";
import { dispatch } from "@/lib/jobs";
import { audit } from "@/lib/audit";

export const maxDuration = 60;
const seg = z.object({ speaker: z.string().min(1).max(80), text: z.string().min(1).max(20000), start: z.number().min(0), end: z.number().min(0) });
const body = z.object({ meetingId: z.string(), segments: z.array(seg).max(20000).optional(), error: z.string().max(500).optional(), joined: z.boolean().optional() });

/** Worker reports the finished recording's transcript (or a failure such as "never admitted"). */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" } });
  if (!m) throw new HttpError(404, "No such recording job");
  if (b.error || !b.segments?.length) {
    await db.meeting.update({ where: { id: m.id }, data: { status: "FAILED", error: b.error ?? "The bot recorded no speech." } });
    await audit(m.workspaceId, null, "bot.failed", "meeting", m.id, { error: b.error ?? "no speech" });
    return { ok: true };
  }
  await saveTranscript(m.id, b.segments);
  await db.meeting.update({ where: { id: m.id }, data: { status: "PROCESSING", source: "BOT", durationSec: Math.round(b.segments.at(-1)!.end), startedAt: m.botClaimedAt ?? m.startedAt } });
  await dispatch("meeting/process", { meetingId: m.id });
  await audit(m.workspaceId, null, "bot.completed", "meeting", m.id, { segments: b.segments.length });
  return { ok: true };
});
