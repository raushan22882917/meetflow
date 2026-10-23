import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const FIELDS = ["summary", "executiveSummary"] as const;
const body = z.union([
  z.object({ field: z.enum(FIELDS), content: z.string().max(8000) }),
  z.object({ field: z.enum(FIELDS), restore: z.string() }),
]);

async function load(id: string, workspaceId: string) {
  const m = await db.meeting.findFirst({ where: { id, workspaceId }, select: { id: true, summary: true, executiveSummary: true } });
  if (!m) throw new HttpError(404, "Not found");
  return m;
}

/** Edit history for a note field, newest first. */
export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  await load(params.id, ctx.workspace.id);
  const field = new URL(req.url).searchParams.get("field") ?? "summary";
  if (!FIELDS.includes(field as never)) throw new HttpError(400, "Unknown field");
  const rows = await db.noteVersion.findMany({ where: { meetingId: params.id, field }, orderBy: { createdAt: "desc" }, take: 20 });
  return { versions: rows.map((r) => ({ id: r.id, content: r.content, createdAt: r.createdAt })) };
});

/** Save an edit (keeping the previous text as a version) or restore an older version. */
export const PUT = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const m = await load(params.id, ctx.workspace.id);
  const b = body.parse(await req.json());
  const current = (m[b.field] as string | null) ?? "";
  let next: string;
  if ("restore" in b) {
    const v = await db.noteVersion.findFirst({ where: { id: b.restore, meetingId: m.id, field: b.field } });
    if (!v) throw new HttpError(404, "Version not found");
    next = v.content;
  } else next = b.content.trim();
  if (next === current) return { ok: true, unchanged: true };
  if (current) await db.noteVersion.create({ data: { meetingId: m.id, field: b.field, content: current, authorId: ctx.user.id } });
  await db.meeting.update({ where: { id: m.id }, data: { [b.field]: next || null } });
  await audit(ctx.workspace.id, ctx.user.id, "meeting.notes_edited", "meeting", m.id, { field: b.field });
  return { ok: true };
});
