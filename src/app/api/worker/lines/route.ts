import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker, markWorkerSeen } from "@/lib/bot";
import { encrypt } from "@/lib/crypto";

const body = z.object({
  meetingId: z.string(),
  lines: z.array(z.object({ seq: z.number().int().min(0).max(20000), speaker: z.string().max(60), text: z.string().min(1).max(2000), at: z.number().min(0).max(86400) })).max(100),
});
const MAX_LINES = 6000; // per meeting: a long call, not a runaway

/** The bot sends the lines it heard or said so far, a few seconds apart, so the meeting page can show them live. Re-sending a line is harmless. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  markWorkerSeen();
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, select: { id: true } });
  if (!m) return { ok: false };
  const lines = b.lines.filter((l) => l.seq < MAX_LINES);
  if (lines.length) await db.liveLine.createMany({ data: lines.map((l) => ({ meetingId: m.id, seq: l.seq, speaker: l.speaker, textEnc: encrypt(l.text), at: l.at })), skipDuplicates: true });
  return { ok: true };
});
export const dynamic = "force-dynamic";
