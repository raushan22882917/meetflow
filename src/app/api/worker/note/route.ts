import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker, markWorkerSeen } from "@/lib/bot";
import { audit } from "@/lib/audit";

const body = z.object({ meetingId: z.string(), note: z.string().min(1).max(300) });

/** The worker reports something the host should see on the meeting page (shown as a banner). */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  markWorkerSeen();
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self" }, select: { id: true, workspaceId: true } });
  if (!m) return { ok: false };
  await audit(m.workspaceId, null, "bot.notice_failed", "meeting", m.id, { note: b.note });
  return { ok: true };
});
export const dynamic = "force-dynamic";
