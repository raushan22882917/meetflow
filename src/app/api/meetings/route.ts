import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { parseTranscript } from "@/lib/transcript";
import { transcribeAudio } from "@/lib/stt";
import { assertMeetingQuota, createMeetingFromSegments } from "@/lib/meetings";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";

export const maxDuration = 300;
const MAX_BYTES = 100 * 1024 * 1024;

const meta = z.object({
  title: z.string().min(1).max(200).default("Untitled meeting"),
  type: z.string().max(50).default("general"),
  startedAt: z.string().datetime().optional().or(z.literal("")),
  transcript: z.string().max(1_000_000).optional(),
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  if (!rateLimit(`upload:${ctx.user.id}`, 20, 60_000)) throw new HttpError(429, "Too many requests");
  await assertMeetingQuota(ctx.workspace.id, ctx.workspace.plan);

  const form = await req.formData();
  const m = meta.parse({
    title: form.get("title") || undefined,
    type: form.get("type") || undefined,
    startedAt: form.get("startedAt") || undefined,
    transcript: (form.get("transcript") as string) || undefined,
  });
  const file = form.get("file");
  let segments;
  let source: "UPLOAD" | "TRANSCRIPT" = "TRANSCRIPT";

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) throw new HttpError(413, "File too large (100MB max)");
    if (file.type.startsWith("audio/") || file.type.startsWith("video/")) {
      segments = await transcribeAudio(Buffer.from(await file.arrayBuffer()), file.type);
      source = "UPLOAD";
    } else {
      segments = parseTranscript(stripCaptions(await file.text()));
    }
  } else if (m.transcript?.trim()) {
    segments = parseTranscript(m.transcript);
  } else {
    throw new HttpError(400, "Provide a transcript, a transcript file, or an audio file");
  }
  if (!segments.length) throw new HttpError(400, "Transcript is empty");

  const meeting = await createMeetingFromSegments({
    workspaceId: ctx.workspace.id,
    organizerId: ctx.user.id,
    title: m.title,
    type: m.type,
    segments,
    startedAt: m.startedAt ? new Date(m.startedAt) : new Date(),
    source,
  });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.created", "meeting", meeting.id, { source });
  return { id: meeting.id };
});

/** Strip WEBVTT/SRT cue numbers and arrows so caption files parse like plain text. */
function stripCaptions(t: string) {
  return t
    .replace(/^WEBVTT.*$/m, "")
    .replace(/^\d+\s*$/gm, "")
    .replace(/(\d{2}:\d{2}:\d{2})[.,]\d{3}\s*-->\s*[\d:.,]+/g, "[$1]")
    .replace(/\[(\d{2}:\d{2}:\d{2})\]\s*\n/g, "[$1] ");
}
