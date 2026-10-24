import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";

export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, select: { id: true } });
  if (!m) throw new HttpError(404, "Not found");
  const rows = await db.noteVersion.findMany({ where: { meetingId: m.id, field: "fullNotes" }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, createdAt: true, content: true, authorId: true } });
  const users = await db.user.findMany({ where: { id: { in: rows.map((r) => r.authorId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
  return { versions: rows.map((r) => { let blocks = 0; try { blocks = (JSON.parse(r.content).blocks ?? JSON.parse(r.content).sections ?? []).length; } catch { /* old row */ } return { id: r.id, createdAt: r.createdAt, by: users.find((u) => u.id === r.authorId)?.name ?? "AI / system", blocks }; }) };
});

/** Restore a version. The current page is kept in History first, so a restore can be undone. */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("MEMBER");
  const { versionId } = z.object({ versionId: z.string() }).parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, select: { id: true, fullNotes: true } });
  const v = await db.noteVersion.findFirst({ where: { id: versionId, meetingId: params.id, field: "fullNotes" } });
  if (!m || !v) throw new HttpError(404, "Version not found");
  if (m.fullNotes) await db.noteVersion.create({ data: { meetingId: m.id, field: "fullNotes", content: JSON.stringify(m.fullNotes), authorId: ctx.user.id } });
  await db.meeting.update({ where: { id: m.id }, data: { fullNotes: { ...JSON.parse(v.content), editedAt: new Date().toISOString() } } });
  return { ok: true };
});
