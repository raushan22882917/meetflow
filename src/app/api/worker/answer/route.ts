import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { parseSettings } from "@/lib/settings";
import { PLANS } from "@/lib/plans";
import { answerFromKnowledge, replyModeFor } from "@/lib/knowledge";
import { audit } from "@/lib/audit";

export const maxDuration = 60;
const MAX_PER_MEETING = 60; // a 1,000-person webinar must not turn into a runaway bill
const body = z.object({ meetingId: z.string(), question: z.string().min(3).max(600), asker: z.string().max(80).optional() });

/** The worker saw a question in the meeting chat. Returns the answer to post, or null (stay quiet) when the shared files don't cover it. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, include: { workspace: true } });
  const mode = m ? replyModeFor(m, parseSettings(m.workspace.settings).botAnswerChat) : "off";
  if (!m || mode === "off" || !PLANS[m.workspace.plan].knowledgeDocs) return { answer: null };
  const asked = await db.auditLog.count({ where: { entityId: m.id, action: "bot.answered" } });
  if (asked >= MAX_PER_MEETING) return { answer: null };
  const r = await answerFromKnowledge(m.workspaceId, m.title, b.question, { mode, notes: m.botReplyNotes });
  if (!r) return { answer: null };
  await audit(m.workspaceId, null, "bot.answered", "meeting", m.id, { question: b.question.slice(0, 300), answer: r.text, source: r.source, asker: b.asker ?? null });
  return { answer: r.source ? `${r.text} (from ${r.source})` : r.text };
});
