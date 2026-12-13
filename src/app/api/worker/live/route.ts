import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker } from "@/lib/bot";
import { HttpError } from "@/lib/rbac";
import { parseSettings } from "@/lib/settings";
import { replyModeFor, knowledgeContext } from "@/lib/knowledge";
import { botLiveInstruction, botLiveTools } from "@/lib/gemini/bot-live";
import { signLiveTicket, vertexLiveEnabled, vertexRelayUrl } from "@/lib/gemini/vertex";
import { audit } from "@/lib/audit";

const body = z.object({ meetingId: z.string() });
const MAX_SESSIONS = 12; // per meeting: a session lasts minutes, reconnects are normal, runaway loops are not

/** The bot asks for a live voice session: a short-lived ticket for the relay plus its instructions (with the workspace notes inside). */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, include: { workspace: true } });
  if (!m) throw new HttpError(404, "No such recording job");
  if (!vertexLiveEnabled()) throw new HttpError(501, "Live voice is not configured on this server.");
  if (replyModeFor(m, parseSettings(m.workspace.settings).botAnswerChat) === "off") throw new HttpError(403, "Replies are switched off for this meeting.");
  const used = await db.auditLog.count({ where: { entityId: m.id, action: "bot.live" } });
  if (used >= MAX_SESSIONS) throw new HttpError(429, "Too many live sessions for this meeting.");
  await audit(m.workspaceId, null, "bot.live", "meeting", m.id, {});
  const notes = await knowledgeContext(m.workspaceId, 9000);
  // Names the speech recogniser tends to garble: the workspace's own list, its members and the people tasks are given to.
  const [members, owners] = await Promise.all([
    db.membership.findMany({ where: { workspaceId: m.workspaceId }, include: { user: { select: { name: true } } }, take: 60 }),
    db.task.findMany({ where: { workspaceId: m.workspaceId, ownerName: { not: null } }, distinct: ["ownerName"], select: { ownerName: true }, take: 40 }),
  ]);
  const vocab = [...new Set([...parseSettings(m.workspace.settings).botVocabulary, ...members.map((x) => x.user.name ?? ""), ...owners.map((x) => x.ownerName ?? "")].map((x) => x.trim()).filter((x) => x.length >= 3 && x.length <= 40))].slice(0, 120);
  return {
    url: `${vertexRelayUrl().replace(/^http/, "ws")}/${signLiveTicket(`bot:${m.id}:${Date.now()}`, 2 * 60_000)}`,
    instruction: botLiveInstruction({ title: m.title, notes, hostNotes: m.botReplyNotes, vocab, now: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "short" }) }),
    tools: botLiveTools,
    vocab,
  };
});
