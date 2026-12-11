export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { buildIcs, userFromToken } from "@/lib/ics";
import { rateLimit } from "@/lib/ratelimit";

/** Subscribable feed of your open tasks that have due dates (and tasks done in the last 14 days). */
export async function GET(req: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  if (!rateLimit(`ics:${params.token.slice(0, 24)}`, 60, 60_000)) return new Response("Too many requests", { status: 429 });
  const user = await userFromToken(params.token);
  if (!user) return new Response("Not found", { status: 404 });
  const tasks = await db.task.findMany({
    where: { ownerId: user.id, due: { not: null }, OR: [{ status: { in: ["TODO", "IN_PROGRESS"] } }, { status: "DONE", completedAt: { gte: new Date(Date.now() - 14 * 86400_000) } }] },
    include: { workspace: { select: { name: true } } }, orderBy: { due: "asc" }, take: 500,
  });
  const body = buildIcs(tasks.map((t) => ({ id: t.id, title: t.title, description: t.description, due: t.due!, priority: t.priority, status: t.status, workspaceName: t.workspace.name })), "Notemaker tasks");
  return new Response(body, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="notemaker.ics"', "cache-control": "private, max-age=300" } });
}
