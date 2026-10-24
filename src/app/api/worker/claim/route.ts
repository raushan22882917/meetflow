export const dynamic = "force-dynamic";
import { botStateFor } from "@/lib/bot-account";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker, markWorkerSeen } from "@/lib/bot";
import { botMinutesAllowed } from "@/lib/usage";
import { consentText } from "@/lib/bot/consent";
import { replyModeFor } from "@/lib/knowledge";
import { PLANS } from "@/lib/plans";
import { parseSettings } from "@/lib/settings";

/**
 * Self-hosted bot worker polls this. Atomically claims the next due meeting (SCHEDULED → RECORDING)
 * and returns what the worker needs to join. Returns {job: null} when idle.
 */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  markWorkerSeen();
  const soon = new Date(Date.now() + 60_000);
  for (let tries = 0; tries < 3; tries++) {
    const m = await db.meeting.findFirst({
      where: { botProvider: "self", botEnabled: true, status: "SCHEDULED", botClaimedAt: null, meetingUrl: { not: null }, OR: [{ scheduledAt: null }, { scheduledAt: { lte: soon } }] },
      orderBy: { createdAt: "asc" },
      include: { workspace: true },
    });
    if (!m) return { job: null };
    const won = await db.meeting.updateMany({ where: { id: m.id, botClaimedAt: null }, data: { botClaimedAt: new Date(), status: "RECORDING", startedAt: new Date() } });
    if (!won.count) continue; // another worker got it
    const allowed = await botMinutesAllowed(m.workspaceId, m.workspace.plan);
    if (allowed <= 0) {
      await db.meeting.update({ where: { id: m.id }, data: { status: "FAILED", error: "The bot did not join: this month's recording hours on your plan are used up. Upgrade to record more." } });
      continue;
    }
    const docs = await db.knowledgeDoc.count({ where: { workspaceId: m.workspaceId } });
    return {
      job: {
        meetingId: m.id, url: m.meetingUrl, title: m.title,
        botName: "Notemaker Bot (recording)",
        consentMessage: consentText(parseSettings(m.workspace.settings).consentMessage),
        maxMinutes: allowed,
        waitMinutes: parseSettings(m.workspace.settings).botWaitMinutes,
        googleState: await botStateFor(m.workspaceId),
        answerChat: PLANS[m.workspace.plan].knowledgeDocs > 0 && (() => { const mode = replyModeFor(m, parseSettings(m.workspace.settings).botAnswerChat); return mode === "any" || (mode === "files" && docs > 0); })(),
      },
    };
  }
  return { job: null };
});
