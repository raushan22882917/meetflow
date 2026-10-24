import { z } from "zod";
import { db } from "@/lib/db";
import { blocksSchema } from "@/lib/blocks";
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

const save = z.object({ blocks: blocksSchema, base: z.string().nullable().optional() });
const SNAPSHOT_EVERY_MS = 10 * 60_000;

/** Save the edited page. `base` is the editedAt the editor loaded: a different value means someone else saved in between. */
export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const b = save.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, select: { id: true, fullNotes: true } });
  if (!m) throw new HttpError(404, "Not found");
  const cur = (m.fullNotes ?? {}) as { editedAt?: string; sections?: unknown; next_steps?: unknown };
  if (b.base !== undefined && (cur.editedAt ?? null) !== b.base) throw new HttpError(409, "Someone else edited these notes. Reload the page to see their changes.");
  const last = await db.noteVersion.findFirst({ where: { meetingId: m.id, field: "fullNotes" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  if (m.fullNotes && (!last || Date.now() - last.createdAt.getTime() > SNAPSHOT_EVERY_MS)) await db.noteVersion.create({ data: { meetingId: m.id, field: "fullNotes", content: JSON.stringify(m.fullNotes), authorId: ctx.user.id } });
  const editedAt = new Date().toISOString();
  await db.meeting.update({ where: { id: m.id }, data: { fullNotes: { sections: [], next_steps: [], ...cur, blocks: b.blocks, editedAt } as never } });
  return { ok: true, editedAt };
});
