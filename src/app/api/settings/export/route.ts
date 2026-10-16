export const dynamic = "force-dynamic";
export const maxDuration = 60;
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { decrypt } from "@/lib/crypto";
import { audit } from "@/lib/audit";

/** Admin: full workspace export (meetings with decrypted transcripts, tasks, decisions, members). */
export const GET = handler(async () => {
  const ctx = await apiCtx("ADMIN");
  const w = ctx.workspace.id;
  const [members, meetings, tasks, decisions] = await Promise.all([
    db.membership.findMany({ where: { workspaceId: w }, select: { role: true, user: { select: { name: true, email: true } } } }),
    db.meeting.findMany({ where: { workspaceId: w }, include: { transcript: { include: { segments: { orderBy: { idx: "asc" } } } } }, orderBy: { startedAt: "desc" }, take: 2000 }),
    db.task.findMany({ where: { workspaceId: w }, include: { links: true }, take: 20000 }),
    db.decision.findMany({ where: { workspaceId: w }, take: 20000 }),
  ]);
  await audit(w, ctx.user.id, "workspace.exported", "workspace", w);
  const out = {
    exportedAt: new Date().toISOString(), workspace: ctx.workspace.name, members,
    meetings: meetings.map((m) => ({ id: m.id, title: m.title, type: m.type, status: m.status, startedAt: m.startedAt, summary: m.summary, openQuestions: m.openQuestions, risks: m.risks, transcript: m.transcript?.segments.map((s) => ({ speaker: s.speaker, start: s.start, end: s.end, text: decrypt(s.textEnc) })) ?? [] })),
    tasks: tasks.map((t) => ({ id: t.id, meetingId: t.meetingId, title: t.title, description: t.description, status: t.status, priority: t.priority, owner: t.ownerName ?? t.ownerEmail, due: t.due, completedAt: t.completedAt, sourceQuote: t.sourceQuote, external: t.links.map((l) => ({ provider: l.provider, id: l.externalId, url: l.url })) })),
    decisions,
  };
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="promisely-workspace-export.json"' } });
});
