import { consentText } from "./consent";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "../db";
import { saveTranscript } from "../meetings";
import { dispatch } from "../jobs";
import { parseSettings } from "../settings";
import { api } from "../integrations/http";
import { HttpError } from "../rbac";
import type { Segment } from "../ai/extract";

const base = () => `https://${process.env.RECALL_REGION ?? "us-west-2"}.recall.ai/api/v1`;
const auth = () => ({ Authorization: `Token ${process.env.RECALL_API_KEY}` });

/** Create (or schedule) a Recall bot. The bot's display name and an in-meeting chat message announce recording. */
export async function createBot(opts: { meetingUrl: string; joinAt?: Date | null; consentMessage: string; f?: typeof fetch }) {
  if (!process.env.RECALL_API_KEY) throw new HttpError(501, "Meeting bot not configured: set RECALL_API_KEY in .env (see README → Recall.ai)");
  const join = opts.joinAt && opts.joinAt.getTime() > Date.now() + 10 * 60_000 ? { join_at: opts.joinAt.toISOString() } : {};
  const r = await api(opts.f ?? fetch, `${base()}/bot/`, {
    headers: auth(),
    json: {
      meeting_url: opts.meetingUrl,
      bot_name: "Notemaker Bot (recording)",
      recording_config: { transcript: { provider: { recallai_streaming: { language_code: "auto" } } } },
      chat: { on_bot_join: { send_to: "everyone", message: opts.consentMessage } },
      ...join,
    },
  });
  return r.id as string;
}

export async function leaveCall(botId: string) {
  await fetch(`${base()}/bot/${botId}/leave_call/`, { method: "POST", headers: auth() }).catch(() => {});
}

export async function deleteBot(botId: string) {
  await fetch(`${base()}/bot/${botId}/`, { method: "DELETE", headers: auth() }).catch(() => {});
}

type RecallPart = { participant?: { name?: string | null }; words?: { text: string; start_timestamp?: { relative?: number }; end_timestamp?: { relative?: number } }[] };

/** Recall transcript JSON → speaker segments. */
export function recallToSegments(parts: RecallPart[]): Segment[] {
  return parts
    .filter((p) => p.words?.length)
    .map((p) => {
      const w = p.words!;
      return { speaker: p.participant?.name?.trim() || "Unknown speaker", text: w.map((x) => x.text).join(" ").trim(), start: w[0].start_timestamp?.relative ?? 0, end: w[w.length - 1].end_timestamp?.relative ?? 0 };
    })
    .filter((s) => s.text);
}

export async function fetchBotTranscript(botId: string, f: typeof fetch = fetch): Promise<Segment[]> {
  const bot = await api(f, `${base()}/bot/${botId}/`, { headers: auth() });
  const url = bot.recordings?.[0]?.media_shortcuts?.transcript?.data?.download_url;
  if (!url) return [];
  const parts = await api<RecallPart[]>(f, url);
  return recallToSegments(parts);
}

export async function ingestBotTranscript(botId: string) {
  const meeting = await db.meeting.findFirst({ where: { botId, botProvider: { not: "self" } } });
  if (!meeting || meeting.status === "DONE" || meeting.status === "REVIEW") return;
  const segments = await fetchBotTranscript(botId);
  if (!segments.length) {
    await db.meeting.update({ where: { id: meeting.id }, data: { status: "FAILED", error: "The bot recorded no speech." } });
    return;
  }
  await saveTranscript(meeting.id, segments);
  await db.meeting.update({ where: { id: meeting.id }, data: { status: "PROCESSING", durationSec: Math.round(segments.at(-1)!.end), source: "BOT" } });
  await dispatch("meeting/process", { meetingId: meeting.id });
}

/** Svix-style signature used by Recall webhooks: HMAC-SHA256 over `${id}.${timestamp}.${body}`, secret `whsec_<base64>`. */
export function verifyRecall(body: string, h: { id: string | null; ts: string | null; sig: string | null }, secret = process.env.RECALL_WEBHOOK_SECRET ?? "") {
  if (!secret || !h.id || !h.ts || !h.sig || Math.abs(Date.now() / 1000 - Number(h.ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const exp = createHmac("sha256", key).update(`${h.id}.${h.ts}.${body}`).digest("base64");
  return h.sig.split(" ").some((s) => {
    const v = s.split(",")[1] ?? "";
    return v.length === exp.length && timingSafeEqual(Buffer.from(v), Buffer.from(exp));
  });
}

export async function consentFor(workspaceId: string) {
  const w = await db.workspace.findUnique({ where: { id: workspaceId } });
  return consentText(parseSettings(w?.settings).consentMessage);
}
