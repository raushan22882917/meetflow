import { db } from "./db";
import { encrypt, decrypt } from "./crypto";
import type { Segment } from "./ai/extract";
import { PLANS } from "./plans";
import { HttpError } from "./rbac";
import { dispatch } from "./jobs";
import type { MeetingSource } from "@prisma/client";

export async function assertMeetingQuota(workspaceId: string, plan: keyof typeof PLANS) {
  const limit = PLANS[plan].meetingsPerMonth;
  if (limit === Infinity) return;
  const since = new Date();
  since.setUTCDate(1);
  since.setUTCHours(0, 0, 0, 0);
  const n = await db.meeting.count({ where: { workspaceId, createdAt: { gte: since } } });
  if (n >= limit) throw new HttpError(402, `Free plan allows ${limit} meetings per month. Upgrade to Pro for unlimited.`);
}

export async function saveTranscript(meetingId: string, segments: Segment[]) {
  const full = segments.map((s) => `${s.speaker}: ${s.text}`).join("\n");
  await db.transcript.upsert({
    where: { meetingId },
    update: {},
    create: {
      meetingId,
      fullTextEnc: encrypt(full),
      segments: { create: segments.map((s, idx) => ({ idx, speaker: s.speaker, textEnc: encrypt(s.text), start: s.start, end: s.end })) },
    },
  });
}

export async function loadSegments(meetingId: string): Promise<Segment[]> {
  const rows = await db.transcriptSegment.findMany({ where: { transcript: { meetingId } }, orderBy: { idx: "asc" } });
  return rows.map((r) => ({ speaker: r.speaker, text: decrypt(r.textEnc), start: r.start, end: r.end }));
}

export async function createMeetingFromSegments(opts: {
  workspaceId: string;
  organizerId: string | null;
  title: string;
  type?: string;
  segments: Segment[];
  startedAt?: Date;
  source: MeetingSource;
  language?: string;
}) {
  const meeting = await db.meeting.create({
    data: {
      workspaceId: opts.workspaceId,
      organizerId: opts.organizerId,
      title: opts.title,
      type: opts.type ?? "general",
      source: opts.source,
      status: "PROCESSING",
      startedAt: opts.startedAt ?? new Date(),
      language: opts.language,
      durationSec: Math.round(opts.segments.at(-1)?.end ?? 0) || null,
    },
  });
  await saveTranscript(meeting.id, opts.segments);
  await dispatch("meeting/process", { meetingId: meeting.id });
  return meeting;
}
