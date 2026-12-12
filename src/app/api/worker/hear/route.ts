import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { parseSettings } from "@/lib/settings";
import { PLANS } from "@/lib/plans";
import { answerFromKnowledge, replyModeFor } from "@/lib/knowledge";
import { transcribeClip, questionFor } from "@/lib/clip-stt";
import { audit } from "@/lib/audit";

export const maxDuration = 60;
const MAX_CLIPS = 900; // transcribed clips per meeting: bounds the speech-to-text bill
const MAX_ANSWERS = 30;
const body = z.object({ meetingId: z.string(), audioB64: z.string().min(100).max(2_000_000), prev: z.string().max(400).optional() });

/** The bot heard a short clip of the call. Returns what was said and, when someone addressed the bot by name, the answer to speak. */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, include: { workspace: true } });
  if (!m) return { heard: "", answer: null };
  const mode = replyModeFor(m, parseSettings(m.workspace.settings).botAnswerChat);
  if (mode === "off" || !PLANS[m.workspace.plan].knowledgeDocs) return { heard: "", answer: null };
  const clips = await db.auditLog.count({ where: { entityId: m.id, action: "bot.heard" } });
  if (clips >= MAX_CLIPS) return { heard: "", answer: null };
  await audit(m.workspaceId, null, "bot.heard", "meeting", m.id, {});
  const heard = await transcribeClip(b.audioB64).catch(() => "");
  const q = heard ? questionFor(heard, b.prev ?? "") : null;
  if (!q) return { heard, answer: null };
  const answered = await db.auditLog.count({ where: { entityId: m.id, action: "bot.answered" } });
  if (answered >= MAX_ANSWERS) return { heard, answer: null };
  const r = await answerFromKnowledge(m.workspaceId, m.title, q, { mode, notes: m.botReplyNotes });
  if (!r) return { heard, answer: null };
  await audit(m.workspaceId, null, "bot.answered", "meeting", m.id, { question: q.slice(0, 300), answer: r.text, source: r.source, via: "voice" });
  return { heard, answer: r.text };
});
