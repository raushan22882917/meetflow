import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { rateLimit } from "@/lib/ratelimit";
import { generateChapters } from "@/lib/chapters";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

/** Create topic chapters for a meeting that doesn't have them yet (older meetings). */
export const POST = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  if (!rateLimit(`chapters:${ctx.workspace.id}`, 20, 3600_000)) throw new HttpError(429, "Too many requests this hour. Try again later.");
  const chapters = await generateChapters(params.id, ctx.workspace.id);
  await audit(ctx.workspace.id, ctx.user.id, "meeting.chapters", "meeting", params.id, { count: chapters.length });
  return { ok: true, chapters };
});
