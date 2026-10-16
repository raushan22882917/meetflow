import type { Task } from "@prisma/client";
import { db } from "./db";
import { parseSettings, type WorkspaceSettings } from "./settings";
import { notifyTaskOwner } from "./comms/notify";
import { sendEmail } from "./comms/email";
import { audit } from "./audit";

// ---------- time helpers (pure) ----------
export function localParts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: (Number(p.hour) % 24) * 60 + Number(p.minute), dow };
}
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** True if `now` falls in the user's quiet hours (handles windows that wrap past midnight). */
export function inQuietHours(now: Date, tz: string, s: Pick<WorkspaceSettings, "quietHours">) {
  const m = localParts(now, tz).minutes, a = mins(s.quietHours.start), b = mins(s.quietHours.end);
  return a === b ? false : a < b ? m >= a && m < b : m >= a || m < b;
}

export function inWorkingHours(now: Date, tz: string, s: Pick<WorkspaceSettings, "workingHours">) {
  const { minutes, dow } = localParts(now, tz);
  return s.workingHours.days.includes(dow) && minutes >= mins(s.workingHours.start) && minutes < mins(s.workingHours.end);
}

/** May we message this user right now? Working day/hours AND not in quiet hours. */
export const canMessageNow = (now: Date, tz: string, s: WorkspaceSettings) => inWorkingHours(now, tz, s) && !inQuietHours(now, tz, s);

// ---------- reminder planning (pure) ----------
export type Due = { kind: "BEFORE_DUE" | "DUE_TODAY" | "OVERDUE_NUDGE" | "ESCALATION"; key: Date };

/**
 * Which reminders are due for this task at `now`? Each has a deterministic `key` (stored as Reminder.scheduledFor)
 * so a reminder fires exactly once no matter how often the sweep runs.
 */
export function dueReminders(task: Pick<Task, "due" | "status" | "snoozedUntil">, s: WorkspaceSettings, now: Date, tz: string): Due[] {
  if (!task.due || (task.status !== "TODO" && task.status !== "IN_PROGRESS")) return [];
  if (task.snoozedUntil && task.snoozedUntil > now) return [];
  const out: Due[] = [];
  const r = s.reminders;
  const dueMs = task.due.getTime(), nowMs = now.getTime();
  const before = new Date(dueMs - r.beforeDueHours * 3600_000);
  if (nowMs >= before.getTime() && nowMs < dueMs && localParts(now, tz).date < localParts(task.due, tz).date) out.push({ kind: "BEFORE_DUE", key: before });
  const dueDay = localParts(task.due, tz).date;
  if (r.onDueDate && localParts(now, tz).date === dueDay && nowMs < dueMs + 12 * 3600_000) out.push({ kind: "DUE_TODAY", key: new Date(`${dueDay}T00:00:00.000Z`) });
  if (r.overdueNudge && localParts(now, tz).date > dueDay) out.push({ kind: "OVERDUE_NUDGE", key: task.due });
  if (nowMs >= dueMs + r.escalateAfterHours * 3600_000) out.push({ kind: "ESCALATION", key: new Date(dueMs + r.escalateAfterHours * 3600_000) });
  return out;
}

const INTRO = {
  BEFORE_DUE: "⏰ Due soon",
  DUE_TODAY: "📅 Due today",
  OVERDUE_NUDGE: "⚠️ This task is overdue",
  ESCALATION: "🚨 Overdue task needs attention",
} as const;

/** Run every 15 min. Sends due reminders respecting working hours, quiet hours and time zones. */
export async function reminderSweep(now = new Date()) {
  const tasks = await db.task.findMany({
    where: { status: { in: ["TODO", "IN_PROGRESS"] }, due: { not: null }, ownerId: { not: null }, OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: now } }] },
    include: { owner: true, workspace: true, meeting: { include: { organizer: true } } },
  });
  let sent = 0;
  for (const t of tasks) {
    const s = parseSettings(t.workspace.settings);
    const tz = t.owner?.timezone ?? "UTC";
    const due = dueReminders(t, s, now, tz);
    if (!due.length) continue;
    for (const d of due) {
      // Escalation goes to the organizer; they have their own tz/quiet hours.
      const target = d.kind === "ESCALATION" ? t.meeting?.organizer : t.owner;
      if (!target || !canMessageNow(now, target.timezone, s)) continue;
      const already = await db.reminder.findUnique({ where: { taskId_kind_scheduledFor: { taskId: t.id, kind: d.kind, scheduledFor: d.key } } });
      if (already?.sentAt) continue;
      // Claim first (unique key) so concurrent sweeps can't double-send.
      const claimed = await db.reminder.create({ data: { taskId: t.id, kind: d.kind, scheduledFor: d.key } }).catch(() => null);
      if (!claimed && !already) continue;
      try {
        if (d.kind === "ESCALATION") {
          if (target.email)
            await sendEmail(target.email, `Overdue: ${t.title}`, `<p>${INTRO.ESCALATION}.</p><p><b>${t.title}</b> (owner: ${t.owner?.name ?? t.ownerName}) was due ${t.due!.toISOString().slice(0, 10)} and is still open.</p><p><a href="${process.env.APP_URL}/tasks">Open Notemaker</a></p>`);
        } else {
          await notifyTaskOwner(t as Task, INTRO[d.kind]);
        }
        await db.reminder.updateMany({ where: { taskId: t.id, kind: d.kind, scheduledFor: d.key }, data: { sentAt: new Date() } });
        sent++;
      } catch (e) {
        console.error("[reminder] failed", t.id, d.kind, (e as Error).message);
        await db.reminder.deleteMany({ where: { taskId: t.id, kind: d.kind, scheduledFor: d.key, sentAt: null } });
      }
    }
  }
  return { checked: tasks.length, sent };
}

// ---------- daily digest ----------
/** Sends each user their open tasks once per local day, at the start of their working hours. */
export async function dailyDigestSweep(now = new Date()) {
  const memberships = await db.membership.findMany({ include: { user: true, workspace: true } });
  let sent = 0;
  for (const m of memberships) {
    const s = parseSettings(m.workspace.settings);
    if (!s.reminders.dailyDigest || !m.user.email) continue;
    const lp = localParts(now, m.user.timezone);
    if (!s.workingHours.days.includes(lp.dow) || lp.minutes < mins(s.workingHours.start) || lp.minutes >= mins(s.workingHours.start) + 120) continue;
    const key = `${lp.date}`;
    const done = await db.auditLog.findFirst({ where: { workspaceId: m.workspaceId, actorId: m.userId, action: "digest.sent", entityId: key } });
    if (done) continue;
    const tasks = await db.task.findMany({ where: { workspaceId: m.workspaceId, ownerId: m.userId, status: { in: ["TODO", "IN_PROGRESS"] } }, orderBy: { due: { sort: "asc", nulls: "last" } }, take: 25 });
    if (!tasks.length) continue;
    const li = tasks.map((t) => `<li>${t.due && t.due < now ? "🔴 " : ""}${t.title.replace(/</g, "&lt;")} <small>${t.due ? "due " + t.due.toISOString().slice(0, 10) : "no deadline"}</small></li>`).join("");
    await sendEmail(m.user.email, `Your open tasks today (${tasks.length})`, `<h3>Your open tasks today</h3><ul>${li}</ul><p><a href="${process.env.APP_URL}/tasks?owner=me">Open Notemaker</a></p>`);
    await audit(m.workspaceId, m.userId, "digest.sent", "digest", key);
    sent++;
  }
  return { sent };
}

// ---------- weekly report ----------
export type WeeklyStats = { promised: number; kept: number; overdue: number; byPerson: { name: string; promised: number; kept: number; overdue: number }[] };

export async function weeklyStats(workspaceId: string, now = new Date()): Promise<WeeklyStats> {
  const since = new Date(now.getTime() - 7 * 86400_000);
  const tasks = await db.task.findMany({ where: { workspaceId, status: { notIn: ["PENDING_REVIEW", "REJECTED"] }, OR: [{ createdAt: { gte: since } }, { completedAt: { gte: since } }, { status: { in: ["TODO", "IN_PROGRESS"] }, due: { lt: now } }] }, include: { owner: true } });
  const by = new Map<string, { name: string; promised: number; kept: number; overdue: number }>();
  let promised = 0, kept = 0, overdue = 0;
  for (const t of tasks) {
    const row = by.get(t.ownerId ?? "-") ?? { name: t.owner?.name ?? t.ownerName ?? "Unassigned", promised: 0, kept: 0, overdue: 0 };
    if (t.createdAt >= since) { promised++; row.promised++; }
    if (t.completedAt && t.completedAt >= since) { kept++; row.kept++; }
    if (t.due && t.due < now && (t.status === "TODO" || t.status === "IN_PROGRESS")) { overdue++; row.overdue++; }
    by.set(t.ownerId ?? "-", row);
  }
  return { promised, kept, overdue, byPerson: [...by.values()].sort((a, b) => b.overdue - a.overdue) };
}

/** Mondays during the admins' working hours; once per ISO week per workspace. */
export async function weeklyReportSweep(now = new Date()) {
  const workspaces = await db.workspace.findMany({ include: { memberships: { where: { role: "ADMIN" }, include: { user: true } } } });
  let sent = 0;
  for (const w of workspaces) {
    const s = parseSettings(w.settings);
    if (!s.reminders.weeklyReport) continue;
    const week = `${localParts(now, "UTC").date.slice(0, 4)}-W${Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / 604800000)}`;
    if (now.getUTCDay() !== 1 || now.getUTCHours() < 4) continue;
    if (await db.auditLog.findFirst({ where: { workspaceId: w.id, action: "weekly_report.sent", entityId: week } })) continue;
    const st = await weeklyStats(w.id, now);
    const pct = st.promised ? Math.round((st.kept / st.promised) * 100) : 0;
    const rows = st.byPerson.map((p) => `<tr><td>${p.name}</td><td>${p.promised}</td><td>${p.kept}</td><td>${p.overdue}</td></tr>`).join("");
    const html = `<h2>${w.name}: weekly promises report</h2><p>Promised <b>${st.promised}</b> · Kept <b>${st.kept}</b> (${pct}%) · Overdue now <b>${st.overdue}</b></p><table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>Person</th><th>Promised</th><th>Kept</th><th>Overdue</th></tr>${rows}</table>`;
    for (const a of w.memberships) if (a.user.email) await sendEmail(a.user.email, `${w.name}: weekly report`, html);
    await audit(w.id, null, "weekly_report.sent", "report", week);
    sent++;
  }
  return { sent };
}

// ---------- retention ----------
export async function retentionSweep(now = new Date()) {
  const ws = await db.workspace.findMany();
  let purged = 0;
  for (const w of ws) {
    const days = parseSettings(w.settings).retentionDays;
    if (!days) continue;
    const cutoff = new Date(now.getTime() - days * 86400_000);
    const r = await db.transcript.deleteMany({ where: { meeting: { workspaceId: w.id, startedAt: { lt: cutoff } } } });
    if (r.count) await audit(w.id, null, "retention.purged", "transcript", undefined, { count: r.count, days });
    purged += r.count;
  }
  return { purged };
}
