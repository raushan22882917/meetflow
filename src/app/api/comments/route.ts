import { z } from "zod";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { findMentions, notifyUser } from "@/lib/notify-inbox";

const post = z.object({
  meetingId: z.string().optional(),
  taskId: z.string().optional(),
  body: z.string().trim().min(1).max(4000),
  kind: z.enum(["comment", "highlight"]).default("comment"),
  at: z.number().min(0).max(86400).optional(),
}).refine((v) => !!v.meetingId || !!v.taskId, "meetingId or taskId required");

async function scope(ctx: { workspace: { id: string } }, q: { meetingId?: string | null; taskId?: string | null }) {
  if (q.meetingId && !(await db.meeting.findFirst({ where: { id: q.meetingId, workspaceId: ctx.workspace.id }, select: { id: true } }))) throw new HttpError(404, "Meeting not found");
  if (q.taskId && !(await db.task.findFirst({ where: { id: q.taskId, workspaceId: ctx.workspace.id }, select: { id: true } }))) throw new HttpError(404, "Task not found");
}

export const GET = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const u = new URL(req.url);
  const q = { meetingId: u.searchParams.get("meetingId"), taskId: u.searchParams.get("taskId") };
  if (!q.meetingId && !q.taskId) throw new HttpError(400, "meetingId or taskId required");
  await scope(ctx, q);
  const rows = await db.comment.findMany({ where: { workspaceId: ctx.workspace.id, ...(q.meetingId ? { meetingId: q.meetingId } : { taskId: q.taskId }) }, orderBy: { createdAt: "asc" }, take: 200 });
  const authors = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.authorId))] } }, select: { id: true, name: true, email: true } });
  return { comments: rows.map((r) => ({ id: r.id, kind: r.kind, body: r.body, at: r.at, createdAt: r.createdAt, author: authors.find((a) => a.id === r.authorId)?.name ?? authors.find((a) => a.id === r.authorId)?.email ?? "Someone", mine: r.authorId === ctx.user.id })) };
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiCtx("MEMBER");
  if (!rateLimit(`comment:${ctx.user.id}`, 30, 60_000)) throw new HttpError(429, "Too many comments. Try again in a minute.");
  const b = post.parse(await req.json());
  await scope(ctx, b);
  const members = (await db.membership.findMany({ where: { workspaceId: ctx.workspace.id }, include: { user: true } })).map((m) => ({ id: m.userId, name: m.user.name, email: m.user.email }));
  const mentions = findMentions(b.body, members).filter((id) => id !== ctx.user.id);
  const c = await db.comment.create({ data: { workspaceId: ctx.workspace.id, meetingId: b.meetingId, taskId: b.taskId, authorId: ctx.user.id, kind: b.kind, body: b.body, at: b.at, mentions } });
  const href = b.meetingId ? `/meetings/${b.meetingId}${b.at !== undefined ? `?t=${Math.floor(b.at)}#t${Math.floor(b.at)}` : ""}` : `/tasks?open=${b.taskId}`;
  for (const id of mentions) await notifyUser({ workspaceId: ctx.workspace.id, userId: id, type: "mention", text: `${ctx.user.name ?? ctx.user.email ?? "Someone"} mentioned you: ${b.body.slice(0, 140)}`, href });
  await audit(ctx.workspace.id, ctx.user.id, b.kind === "highlight" ? "meeting.highlighted" : "comment.added", b.meetingId ? "meeting" : "task", b.meetingId ?? b.taskId);
  return { ok: true, id: c.id, mentioned: mentions.length };
});
