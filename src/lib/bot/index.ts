import { timingSafeEqual } from "crypto";
import { db } from "../db";
import { HttpError } from "../rbac";
import { dispatch } from "../jobs";
import { consentFor, createBot, deleteBot, leaveCall } from "./recall";

/**
 * Meeting-bot dispatcher. Two providers:
 *  - "recall": managed bots via Recall.ai (RECALL_API_KEY).
 *  - "self":   your own worker (./worker) that joins calls in a headless browser; it pulls jobs from /api/worker/claim
 *              using WORKER_SECRET. No third-party vendor.
 * BOT_PROVIDER=self|recall forces one; otherwise Recall is used when its key exists, else self when WORKER_SECRET exists.
 */
/** Last time a self-hosted worker polled this server (in-memory; one app process). Drives the "bot ready" indicator. */
let workerSeenAt = 0;
export const markWorkerSeen = () => { workerSeenAt = Date.now(); };
export const workerOnline = () => Date.now() - workerSeenAt < 60_000;

export type BotProvider = "recall" | "self";

export function botProvider(): BotProvider | null {
  const forced = process.env.BOT_PROVIDER;
  if (forced === "self" && process.env.WORKER_SECRET) return "self";
  if (forced === "recall" && process.env.RECALL_API_KEY) return "recall";
  if (process.env.RECALL_API_KEY) return "recall";
  if (process.env.WORKER_SECRET) return "self";
  return null;
}

export function requireBotProvider(): BotProvider {
  const p = botProvider();
  if (!p) throw new HttpError(501, "Meeting bot not configured: run the self-hosted worker (set WORKER_SECRET, see worker/README.md) or set RECALL_API_KEY.");
  return p;
}

/** Arrange for a bot to join. Returns the values to store on the Meeting row. */
export async function startBot(opts: { meetingId?: string; meetingUrl: string; joinAt?: Date | null; workspaceId: string }) {
  const provider = requireBotProvider();
  if (provider === "recall") {
    const botId = await createBot({ meetingUrl: opts.meetingUrl, joinAt: opts.joinAt, consentMessage: await consentFor(opts.workspaceId) });
    return { botId, botProvider: provider as string };
  }
  // Self-hosted: the worker claims the meeting row itself; the marker keeps schedulers from dispatching twice.
  return { botId: `self_${opts.meetingId ?? crypto.randomUUID()}`, botProvider: provider as string };
}

export async function stopBot(m: { botId: string | null; botProvider: string | null }) {
  if (m.botProvider === "recall" && m.botId) await deleteBot(m.botId);
}

/** Constant-time check of the worker bearer token. */
export function assertWorker(req: Request) {
  const want = process.env.WORKER_SECRET ?? "";
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  if (!want || given.length !== want.length || !timingSafeEqual(Buffer.from(given), Buffer.from(want))) throw new HttpError(401, "Bad worker token");
}

/**
 * Watchdog for the meeting lifecycle (runs with the calendar sweep). Nothing is allowed to sit in a live state forever:
 *  - RECORDING with no worker heartbeat for 20 min → FAILED (the worker pings every few seconds).
 *  - SCHEDULED with the bot on, 15 min past start and never claimed → FAILED (worker offline), so the dashboard says why.
 *  - PROCESSING for 15+ min with a transcript saved → processing is re-queued (extraction is cached per transcript, so it's free).
 */
export async function reapStaleBots() {
  const now = Date.now();
  const lost = await db.meeting.updateMany({
    where: { botProvider: { in: ["self", "discord"] }, status: "RECORDING", botClaimedAt: { lt: new Date(now - 20 * 60_000) } },
    data: { status: "FAILED", error: "The bot worker stopped responding mid-meeting, so no transcript was saved." },
  });
  const unclaimed = await db.meeting.updateMany({
    where: { botProvider: "self", botEnabled: true, status: "SCHEDULED", botClaimedAt: null, scheduledAt: { lt: new Date(now - 15 * 60_000) } },
    data: { status: "FAILED", error: "No bot worker picked this meeting up. Check that the bot worker is running." },
  });
  const stuck = await db.meeting.findMany({ where: { status: "PROCESSING", createdAt: { lt: new Date(now - 15 * 60_000) }, transcript: { isNot: null } }, select: { id: true }, take: 20 });
  for (const m of stuck) await dispatch("meeting/process", { meetingId: m.id });
  return lost.count + unclaimed.count + stuck.length;
}

/** Ask a live bot to leave now. Self-hosted: flag the job (worker polls it). Recall: tell the bot to leave the call. */
export async function stopRecording(meetingId: string, workspaceId: string) {
  const m = await db.meeting.findFirst({ where: { id: meetingId, workspaceId, status: "RECORDING" } });
  if (!m) throw new HttpError(404, "This meeting isn't recording");
  if (m.botProvider === "recall" && m.botId) await leaveCall(m.botId);
  else await db.meeting.update({ where: { id: m.id }, data: { botStopRequested: true } });
  return { ok: true };
}
