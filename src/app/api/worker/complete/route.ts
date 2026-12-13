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
const exchange = z.object({ question: z.string().max(400), answer: z.string().max(800), asker: z.string().max(80).nullable().optional(), via: z.string().max(10) });
const body = z.object({ meetingId: z.string(), exchanges: z.array(exchange).max(40).optional(), segments: z.array(seg).max(20000).optional(), error: z.string().max(500).optional(), joined: z.boolean().optional() });

/** Worker reports the finished recording's transcript (or a failure such as "never admitted"). */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  // A transcript that arrives after the watchdog gave up (slow transcription, network blip) still wins over "failed".
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: { in: ["self", "discord"] }, OR: [{ status: "RECORDING" }, ...(b.segments?.length ? [{ status: "FAILED" as const }] : [])] } });
  if (!m) throw new HttpError(404, "No such recording job");
  // Could not get into the call (page half-loaded, host not there yet, lobby hiccup): try again in a minute, up to 3 times,
  // as long as the meeting is still within 45 minutes of its start. Joining late should still work.
  if (m.botProvider === "self" && b.error && /^(Could not|Bot error)/.test(b.error)) {
    const tries = await db.auditLog.count({ where: { entityId: m.id, action: "bot.retry" } });
    const anchor = (m.scheduledAt ?? m.createdAt).getTime();
    if (tries < 3 && Date.now() < anchor + 45 * 60_000) {
      await db.meeting.update({ where: { id: m.id }, data: { status: "SCHEDULED", botClaimedAt: null, scheduledAt: new Date(Date.now() + 60_000), error: null } });
      await audit(m.workspaceId, null, "bot.retry", "meeting", m.id, { attempt: tries + 1, error: b.error });
      return { ok: true, retry: true };
    }
  }
  if (b.error || !b.segments?.length) {
    await db.meeting.update({ where: { id: m.id }, data: { status: "FAILED", error: b.error ?? "The bot recorded no speech." } });
    await audit(m.workspaceId, null, "bot.failed", "meeting", m.id, { error: b.error ?? "no speech" });
    return { ok: true };
  }
  await saveTranscript(m.id, b.segments);
  await db.liveLine.deleteMany({ where: { meetingId: m.id } }); // the saved transcript replaces the live lines
  // Spoken questions and answers (live voice) appear on the meeting page like the chat ones.
  for (const x of b.exchanges ?? []) await audit(m.workspaceId, null, "bot.answered", "meeting", m.id, { question: x.question, answer: x.answer, asker: x.asker ?? null, via: x.via });
  await db.meeting.update({ where: { id: m.id }, data: { status: "PROCESSING", error: null, source: "BOT", durationSec: Math.round(b.segments.at(-1)!.end) } });
  await dispatch("meeting/process", { meetingId: m.id });
  await audit(m.workspaceId, null, "bot.completed", "meeting", m.id, { segments: b.segments.length });
  return { ok: true };
});
