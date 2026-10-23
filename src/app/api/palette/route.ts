import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";

/** Quick-jump results for the command palette: titles only, a handful per kind. */
export const GET = handler(async (req: Request) => {
  const ctx = await apiCtx("VIEWER");
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return { meetings: [], tasks: [], projects: [], people: [] };
  const ws = ctx.workspace.id;
  const like = { contains: q, mode: "insensitive" as const };
  const [meetings, tasks, projects, people] = await Promise.all([
    db.meeting.findMany({ where: { workspaceId: ws, title: like }, select: { id: true, title: true }, orderBy: { startedAt: "desc" }, take: 5 }),
    db.task.findMany({ where: { workspaceId: ws, title: like, status: { not: "REJECTED" } }, select: { id: true, title: true, meetingId: true }, orderBy: { updatedAt: "desc" }, take: 5 }),
    db.project.findMany({ where: { workspaceId: ws, name: like }, select: { id: true, name: true }, take: 4 }),
    db.membership.findMany({ where: { workspaceId: ws, user: { OR: [{ name: like }, { email: like }] } }, select: { userId: true, user: { select: { name: true, email: true } } }, take: 4 }),
  ]);
  return { meetings, tasks, projects, people: people.map((p) => ({ id: p.userId, name: p.user.name ?? p.user.email })) };
});
