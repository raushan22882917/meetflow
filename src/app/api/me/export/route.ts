export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";

/** "Download my data": everything we hold about the signed-in user. */
export const GET = handler(async () => {
  const ctx = await apiCtx("VIEWER");
  const [user, memberships, tasks, organized, audit] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: ctx.user.id }, select: { id: true, name: true, email: true, emailVerified: true, timezone: true, phone: true, createdAt: true } }),
    db.membership.findMany({ where: { userId: ctx.user.id }, select: { role: true, createdAt: true, workspace: { select: { id: true, name: true } } } }),
    db.task.findMany({ where: { ownerId: ctx.user.id }, select: { id: true, title: true, description: true, status: true, priority: true, due: true, createdAt: true, completedAt: true, sourceQuote: true } }),
    db.meeting.findMany({ where: { organizerId: ctx.user.id }, select: { id: true, title: true, startedAt: true, summary: true } }),
    db.auditLog.findMany({ where: { actorId: ctx.user.id }, select: { action: true, entity: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1000 }),
  ]);
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), user, memberships, tasksOwned: tasks, meetingsOrganized: organized, activity: audit }, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="notemaker-my-data.json"' },
  });
});
