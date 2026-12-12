import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/rbac";
import { synthesizeSpeech } from "@/lib/tts";

export const maxDuration = 60;
const MAX_PER_MEETING = 30; // the bot must not be able to talk (and spend) without limit
const body = z.object({ meetingId: z.string(), text: z.string().min(2).max(400) });

/** The bot worker asks for a line to be spoken in the call. Returns PCM audio; the worker plays it. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, select: { id: true, workspaceId: true } });
  if (!m) throw new HttpError(404, "No active bot meeting with that id.");
  const spoken = await db.auditLog.count({ where: { entityId: m.id, action: "bot.spoke" } });
  if (spoken >= MAX_PER_MEETING) throw new HttpError(429, "The bot has spoken the maximum number of times in this meeting.");
  const speech = await synthesizeSpeech(b.text);
  await audit(m.workspaceId, null, "bot.spoke", "meeting", m.id, { text: b.text.slice(0, 300) });
  return speech;
});
