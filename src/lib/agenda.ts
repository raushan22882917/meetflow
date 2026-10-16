import { db } from "./db";
import { sendEmail } from "./comms/email";
import { audit } from "./audit";

/** Agenda for the next meeting in a recurring series, built from open items of earlier meetings. */
export async function buildAgenda(workspaceId: string, seriesKey: string, excludeMeetingId?: string) {
  const previous = await db.meeting.findMany({
    where: { workspaceId, seriesKey, id: { not: excludeMeetingId }, status: { in: ["REVIEW", "DONE"] } },
    orderBy: { startedAt: "desc" },
    take: 4,
    include: { tasks: { where: { status: { in: ["TODO", "IN_PROGRESS"] } }, include: { owner: true } } },
  });
  const tasks = previous.flatMap((m) => m.tasks);
  const questions = previous[0] ? (previous[0].openQuestions as string[]) : [];
  const risks = previous[0] ? (previous[0].risks as string[]) : [];
  const now = new Date();
  const lines = [
    "Agenda (auto-generated from open items)",
    "",
    `1. Review open action items (${tasks.length})`,
    ...tasks.map((t) => `   - ${t.title} — ${t.owner?.name ?? t.ownerName ?? "unassigned"}${t.due ? `, due ${t.due.toISOString().slice(0, 10)}${t.due < now ? " (OVERDUE)" : ""}` : ""}`),
    questions.length ? "\n2. Open questions" : "",
    ...questions.map((q) => `   - ${q}`),
    risks.length ? "\n3. Risks & blockers" : "",
    ...risks.map((q) => `   - ${q}`),
    "\nNew business / decisions needed",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "");
  return { text: lines.join("\n"), taskCount: tasks.length };
}

/** Email the organizer an agenda ~1h before each upcoming recurring meeting. Idempotent via audit log. */
export async function agendaSweep(now = new Date()) {
  const soon = await db.meeting.findMany({
    where: { status: "SCHEDULED", seriesKey: { not: null }, scheduledAt: { gte: now, lte: new Date(now.getTime() + 60 * 60_000) } },
    include: { organizer: true },
  });
  let sent = 0;
  for (const m of soon) {
    if (await db.auditLog.findFirst({ where: { workspaceId: m.workspaceId, action: "agenda.sent", entityId: m.id } })) continue;
    const a = await buildAgenda(m.workspaceId, m.seriesKey!, m.id);
    if (!a.taskCount || !m.organizer?.email) continue;
    await sendEmail(m.organizer.email, `Agenda: ${m.title}`, `<pre style="font-family:inherit;white-space:pre-wrap">${a.text}</pre>`);
    await audit(m.workspaceId, null, "agenda.sent", "meeting", m.id);
    sent++;
  }
  return { sent };
}
