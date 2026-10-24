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
  // A transcript that arrives after the watchdog gave up (slow transcription, network blip) still wins over "failed".
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", OR: [{ status: "RECORDING" }, ...(b.segments?.length ? [{ status: "FAILED" as const }] : [])] } });
  if (!m) throw new HttpError(404, "No such recording job");
  if (b.error || !b.segments?.length) {
    await db.meeting.update({ where: { id: m.id }, data: { status: "FAILED", error: b.error ?? "The bot recorded no speech." } });
    await audit(m.workspaceId, null, "bot.failed", "meeting", m.id, { error: b.error ?? "no speech" });
    return { ok: true };
  }
  await saveTranscript(m.id, b.segments);
  await db.meeting.update({ where: { id: m.id }, data: { status: "PROCESSING", error: null, source: "BOT", durationSec: Math.round(b.segments.at(-1)!.end) } });
  await dispatch("meeting/process", { meetingId: m.id });
  await audit(m.workspaceId, null, "bot.completed", "meeting", m.id, { segments: b.segments.length });
  return { ok: true };
});
