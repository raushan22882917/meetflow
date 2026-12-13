import { z } from "zod";
import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { assertWorker, markWorkerSeen, startBot } from "@/lib/bot";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/rbac";
import { assertRecordingQuota } from "@/lib/usage";
import { sendWorkspaceEmail } from "@/lib/comms/email";
import { decrypt } from "@/lib/crypto";

const LINK = /zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com/;
const iso = z.string().datetime({ offset: true });
/** Optional text the model may fill loosely ("tomorrow", "", null): anything that is not a real timestamp is simply dropped. */
const looseIso = z.preprocess((v) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) && /\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v).toISOString() : undefined), z.string().optional());
const looseText = z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 100) : undefined), z.string().optional());
const body = z.discriminatedUnion("action", [
  z.object({ meetingId: z.string(), action: z.literal("schedule_meeting"), title: z.string().trim().min(1).max(200), scheduledAt: iso, meetingUrl: z.preprocess((v) => (typeof v === "string" && LINK.test(v) ? v : undefined), z.string().url().optional()) }),
  z.object({ meetingId: z.string(), action: z.literal("list_tasks") }),
  z.object({ meetingId: z.string(), action: z.literal("complete_task"), title: z.string().trim().min(1).max(300) }),
  z.object({ meetingId: z.string(), action: z.literal("email_tasks"), to: looseText }),
  z.object({ meetingId: z.string(), action: z.literal("note_decision"), text: z.string().trim().min(3).max(500) }),
  z.object({ meetingId: z.string(), action: z.literal("email_summary"), to: looseText }),
  z.object({ meetingId: z.string(), action: z.literal("add_task"), title: z.string().trim().min(1).max(300), owner: looseText, due: looseIso }),
]);
const MAX_ACTIONS = 8; // per meeting: the model must not loop

/**
 * Something a person asked Mishka to do out loud, after they said yes to it (the worker checks that before calling).
 * Nothing leaves MeetFlow from here: a scheduled meeting is a calendar entry in the workspace, and a task waits for review before any integration sees it.
 */
export const POST = handler(async (req: Request) => {
  assertWorker(req);
  markWorkerSeen();
  const b = body.parse(await req.json());
  const m = await db.meeting.findFirst({ where: { id: b.meetingId, botProvider: "self", status: "RECORDING" }, select: { id: true, workspaceId: true, organizerId: true, workspace: { select: { plan: true } } } });
  if (!m) throw new HttpError(404, "No such recording job");
  const used = await db.auditLog.count({ where: { entityId: m.id, action: "bot.action" } });
  if (used >= MAX_ACTIONS) throw new HttpError(429, "Too many actions for this meeting.");
  await audit(m.workspaceId, null, "bot.action", "meeting", m.id, { action: b.action });

  if (b.action === "schedule_meeting") {
    const when = new Date(b.scheduledAt);
    if (when.getTime() < Date.now() - 5 * 60_000) throw new HttpError(400, "That time is in the past.");
    let started: { botId: string | null; botProvider: string | null } = { botId: null, botProvider: null };
    const id = crypto.randomUUID();
    if (b.meetingUrl) {
      await assertRecordingQuota(m.workspaceId, m.workspace.plan);
      started = await startBot({ meetingId: id, meetingUrl: b.meetingUrl, joinAt: when, workspaceId: m.workspaceId });
    }
    await db.meeting.create({ data: { id, workspaceId: m.workspaceId, organizerId: m.organizerId, title: b.title, type: "general", source: "BOT", status: "SCHEDULED", scheduledAt: when, startedAt: when, meetingUrl: b.meetingUrl ?? null, botEnabled: !!b.meetingUrl, botId: started.botId, botProvider: started.botProvider } });
    await audit(m.workspaceId, null, "meeting.scheduled", "meeting", id, { by: "mishka", fromMeeting: m.id });
    return { ok: true, message: `Scheduled "${b.title}" in MeetFlow.`, id };
  }

  const OPEN = { notIn: ["DONE", "REJECTED"] as ("DONE" | "REJECTED")[] };
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

  if (b.action === "list_tasks") {
    const open = await db.task.findMany({ where: { workspaceId: m.workspaceId, status: { ...OPEN } }, orderBy: [{ due: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 6, select: { title: true, ownerName: true, due: true } });
    if (!open.length) return { ok: true, message: "There are no open tasks right now." };
    return { ok: true, message: `Open tasks: ${open.map((t, i) => `${i + 1}, ${t.title}${t.ownerName ? ` for ${t.ownerName}` : ""}${t.due ? `, due ${t.due.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : ""}`).join("; ")}.` };
  }

  if (b.action === "complete_task") {
    const q = b.title.toLowerCase();
    const open = await db.task.findMany({ where: { workspaceId: m.workspaceId, status: { ...OPEN } }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 200 });
    let hits = open.filter((t) => t.title.toLowerCase().includes(q) || q.includes(t.title.toLowerCase()));
    if (hits.length > 1 && hits.every((h) => h.title.toLowerCase() === hits[0].title.toLowerCase())) hits = [hits[0]]; // the same task twice: close the newest
    if (hits.length !== 1) return { ok: false, message: hits.length ? `More than one task matches: ${hits.slice(0, 3).map((h) => h.title).join("; ")}. Ask which one.` : "I could not find an open task with that name." };
    await db.task.update({ where: { id: hits[0].id }, data: { status: "DONE", completedAt: new Date() } });
    await audit(m.workspaceId, null, "task.completed", "task", hits[0].id, { by: "mishka" });
    return { ok: true, message: `Marked "${hits[0].title}" as done.` };
  }

  if (b.action === "note_decision") {
    if (await db.decision.findFirst({ where: { meetingId: m.id, text: b.text }, select: { id: true } })) return { ok: true, message: "That decision is already noted." };
    const d = await db.decision.create({ data: { workspaceId: m.workspaceId, meetingId: m.id, text: b.text, decidedBy: "Noted aloud by Mishka" } });
    await audit(m.workspaceId, null, "decision.created", "decision", d.id, { by: "mishka" });
    return { ok: true, message: `Noted the decision: "${b.text.slice(0, 120)}".` };
  }

  if (b.action === "email_summary") {
    const members = await db.membership.findMany({ where: { workspaceId: m.workspaceId }, include: { user: { select: { name: true, email: true } } } });
    const q = (b.to ?? "").toLowerCase();
    const who = q ? members.find((x) => (x.user.name ?? "").toLowerCase().includes(q) || (x.user.email ?? "").toLowerCase().startsWith(q)) : members.find((x) => x.userId === m.organizerId);
    if (!who || !who.user.email) return { ok: false, message: "I can only email people in this workspace who have an email address, and I could not find that person." };
    const [lines, decisions, open] = await Promise.all([
      db.liveLine.findMany({ where: { meetingId: m.id }, orderBy: { seq: "desc" }, take: 80 }),
      db.decision.findMany({ where: { meetingId: m.id }, orderBy: { createdAt: "asc" }, take: 20, select: { text: true } }),
      db.task.findMany({ where: { workspaceId: m.workspaceId, meetingId: m.id, status: { ...OPEN } }, orderBy: { createdAt: "asc" }, take: 30, select: { title: true, ownerName: true, due: true } }),
    ]);
    const said = lines.reverse().map((l) => `<p style="margin:2px 0"><b>${esc(l.speaker)}:</b> ${esc(decrypt(l.textEnc))}</p>`).join("");
    const li = (arr: string[]) => (arr.length ? `<ul>${arr.map((x) => `<li>${x}</li>`).join("")}</ul>` : "<p><i>None yet.</i></p>");
    const html = `<p>Mishka sent this because it was asked to in the meeting. It is a quick recap, not the final summary: that arrives when the meeting ends.</p><h3>Decisions</h3>${li(decisions.map((x) => esc(x.text)))}<h3>Open tasks</h3>${li(open.map((t) => `${esc(t.title)}${t.ownerName ? ` (${esc(t.ownerName)})` : ""}${t.due ? `, due ${t.due.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : ""}`))}<h3>What was said (latest)</h3>${said || "<p><i>Nothing captured yet.</i></p>"}`;
    await sendWorkspaceEmail(m.workspaceId, who.user.email, "Quick recap of your meeting (sent by Mishka)", html);
    await audit(m.workspaceId, null, "bot.email_summary", "meeting", m.id, { to: who.userId });
    return { ok: true, message: `Emailed the recap to ${who.user.name ?? "them"}.` };
  }

  if (b.action === "email_tasks") {
    const members = await db.membership.findMany({ where: { workspaceId: m.workspaceId }, include: { user: { select: { name: true, email: true } } } });
    const q = (b.to ?? "").toLowerCase();
    const who = q ? members.find((x) => (x.user.name ?? "").toLowerCase().includes(q) || (x.user.email ?? "").toLowerCase().startsWith(q)) : members.find((x) => x.userId === m.organizerId);
    if (!who || !who.user.email) return { ok: false, message: "I can only email people in this workspace who have an email address, and I could not find that person." };
    const open = await db.task.findMany({ where: { workspaceId: m.workspaceId, meetingId: m.id, status: { ...OPEN } }, orderBy: { createdAt: "asc" }, take: 30, select: { title: true, ownerName: true, due: true } });
    const rows = open.map((t) => `<li>${esc(t.title)}${t.ownerName ? ` (${esc(t.ownerName)})` : ""}${t.due ? `, due ${t.due.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : ""}</li>`).join("");
    await sendWorkspaceEmail(m.workspaceId, who.user.email, "Tasks from your meeting (sent by Mishka)", `<p>Mishka sent this because it was asked to in the meeting.</p>${rows ? `<ul>${rows}</ul>` : "<p>No tasks were added in this meeting yet.</p>"}<p>Review and approve tasks in MeetFlow before they go to other tools.</p>`);
    await audit(m.workspaceId, null, "bot.email_tasks", "meeting", m.id, { to: who.userId });
    return { ok: true, message: `Emailed the task list to ${who.user.name ?? "them"}.` };
  }

  const t = await db.task.create({ data: { workspaceId: m.workspaceId, meetingId: m.id, title: b.title, ownerName: b.owner ?? null, due: b.due ? new Date(b.due) : null, needsReview: !b.owner || !b.due, sourceQuote: "Asked aloud in the meeting and confirmed by voice.", createdById: m.organizerId } });
  await audit(m.workspaceId, null, "task.created", "task", t.id, { by: "mishka" });
  return { ok: true, message: `Added the task "${b.title}". It waits in MeetFlow for review before anything is sent.`, id: t.id };
});
export const dynamic = "force-dynamic";
