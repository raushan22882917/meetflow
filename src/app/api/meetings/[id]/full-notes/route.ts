import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { generateFullNotes } from "@/lib/full-notes";
import { audit } from "@/lib/audit";

export const maxDuration = 120;

/** Write (or rewrite) the detailed notes for a meeting. */
export const POST = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  if (!rateLimit(`fullnotes:${ctx.workspace.id}`, 12, 3600_000)) throw new HttpError(429, "Too many requests this hour. Try again later.");
  const notes = await generateFullNotes(params.id, ctx.workspace.id);
  await audit(ctx.workspace.id, ctx.user.id, "meeting.fullnotes", "meeting", params.id);
  return { ok: true, notes };
});
