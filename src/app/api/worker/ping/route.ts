export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker, markWorkerSeen } from "@/lib/bot";

/** Worker heartbeat during a recording: refreshes the claim and learns whether a user asked it to stop. */
export const GET = handler(async (req: Request) => {
  assertWorker(req);
  markWorkerSeen();
  const id = new URL(req.url).searchParams.get("meetingId") ?? "";
  const m = await db.meeting.findFirst({ where: { id, botProvider: { in: ["self", "discord"] }, status: "RECORDING" }, select: { botStopRequested: true } });
  if (!m) return { stop: true, reason: "no longer recording" };
  await db.meeting.update({ where: { id }, data: { botClaimedAt: new Date() } }); // keeps the stale-job reaper away
  return { stop: m.botStopRequested };
});
