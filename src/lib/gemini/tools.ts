import { Type, type FunctionDeclaration } from "@google/genai";
import { db } from "../db";
import { calendarCoverage } from "../member-calendar";
import { askMeetings } from "../ask";
import { searchKnowledgeSemantic } from "../knowledge";
import { geminiChat, recordGeminiUsage } from "../ai/gemini";
import {
  cancelCalendarEvent,
  checkCalendarAvailability,
  createCalendarEvent,
  findCommonSlots,
  rescheduleCalendarEvent,
} from "../calendar";
import { startBot, botProvider } from "../bot";
import { generateFullNotes } from "../full-notes";
import { sendWorkspaceEmail } from "../comms/email";
import { postMeetingSummary } from "../comms/slack";
import { notifyUser } from "../notify-inbox";
import * as svc from "../service";
import { audit } from "../audit";
import { hasRole, HttpError } from "../rbac";
import { confirmGate, recordUndoable, lastUndoable, markUndone, describeUndo, argsHash, type UndoStep } from "./safety";
import { evaluateMeetingPolicy } from "./policy";
import { repurposeMeeting, isAudience, isChannel, isLanguage, AUDIENCES, CHANNELS, LANGUAGES } from "../repurpose";
import { LEDGER_KINDS, describeLedger, ledgerPolicyReasons, normalizeLedger, sameEntry, type LedgerEntry } from "./ledger";
import { approverIds, getApproval, markApprovalUsed, requestApproval } from "./approvals";
import type { Plan, Role } from "@prisma/client";

export type ToolCtx = {
  workspaceId: string;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  role: Role;
  plan: Plan;
};

export const GEMINI_LIVE_SYSTEM_INSTRUCTION = `You are MeetFlow, a real-time voice AI meeting & workspace assistant powered by Gemini Live.
You speak concisely, naturally, and directly (1-3 short sentences per turn unless reading back details).
Always use your tools to look up real meetings, tasks, knowledge docs, and Google Calendar availability—never guess or fabricate.
CRITICAL SAFETY RULE: Before executing any mutating action (create_meeting, reschedule_meeting, cancel_meeting, create_tasks, create_meeting_bot, send_notification, undo_last_action), first call the tool WITHOUT confirmed. It returns a summary and a confirmationToken. Read the summary aloud and ask for verbal confirmation. Only after the user clearly says yes, call the tool again with the same arguments plus confirmed=true and that confirmationToken. If the user corrects any detail, start over with a fresh call. The server rejects any write that lacks a valid token. If the user says "undo", "take that back" or "cancel that", call undo_last_action.
VOICE LEDGER: when the user dictates a business record (a delivery, sale, payment, expense, field visit, claim or compliance check) call log_ledger_entry. Fill heardConfidence honestly: "low" if the audio was noisy, you guessed a name or number, or you are unsure of an amount; never guess a number. Read the summary back and wait for a yes. If the user corrects anything mid-sentence or after the read-back, use the corrected value and start over with a fresh call. Use ledger_summary to answer questions about totals and recent entries.
EXCEPTIONS: If a tool returns an "exception" (unclear attendee, past time, duplicate, conflict), do not retry the same call. Tell the user what is wrong in one sentence and offer the suggested alternatives or ask for the missing detail. If a tool returns needsApproval, tell the user a second person must approve (give the reasons), do not ask them to confirm yet, and when they come back call check_approval_status. Once it is approved, call the original tool again with the same arguments plus approvalId.`;

export const GEMINI_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_meetings",
    description: "Search past meetings, transcripts, summaries, and decisions in the workspace.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Natural language question or keywords to search across meetings" },
        sinceDays: { type: Type.NUMBER, description: "Optional number of past days to search (e.g. 7, 30)" },
      },
      required: ["query"],
    },
  },
  {
    name: "search_enterprise_knowledge",
    description: "Search uploaded company knowledge docs and synced Google Drive/Docs files, with optional Google Search grounding.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Question or topic to search in knowledge base" },
        useGoogleSearch: { type: Type.BOOLEAN, description: "Set true to also ground with live Google Search if docs do not cover it" },
      },
      required: ["query"],
    },
  },
  {
    name: "check_calendar_availability",
    description: "Check Google Calendar FreeBusy availability for one or more participant emails in a time window.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        emails: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Participant email addresses" },
        timeMin: { type: Type.STRING, description: "ISO 8601 start timestamp" },
        timeMax: { type: Type.STRING, description: "ISO 8601 end timestamp" },
      },
      required: ["emails", "timeMin", "timeMax"],
    },
  },
  {
    name: "find_common_slots",
    description: "Find common available meeting time slots across multiple participants on Google Calendar.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        emails: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Participant email addresses" },
        durationMin: { type: Type.NUMBER, description: "Meeting duration in minutes (default 30)" },
        timeMin: { type: Type.STRING, description: "ISO 8601 window start" },
        timeMax: { type: Type.STRING, description: "ISO 8601 window end" },
      },
      required: ["emails", "timeMin", "timeMax"],
    },
  },
  {
    name: "prepare_meeting",
    description: "Prepare a pre-meeting briefing: open tasks, recent decisions, and relevant knowledge for an upcoming topic or meeting.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING, description: "Meeting title or topic" },
      },
      required: ["topic"],
    },
  },
  {
    name: "create_meeting",
    description: "Create a Google Calendar event with an auto-generated Google Meet link and save it in MeetFlow. Requires confirmed=true after spoken read-back.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Meeting title" },
        startIso: { type: Type.STRING, description: "ISO 8601 start time" },
        durationMin: { type: Type.NUMBER, description: "Duration in minutes (default 30)" },
        attendees: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Attendee email addresses" },
        description: { type: Type.STRING, description: "Optional agenda/description" },
        enableBot: { type: Type.BOOLEAN, description: "Whether to schedule the MeetFlow bot to join" },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms the read-back" },
      },
      required: ["title", "startIso"],
    },
  },
  {
    name: "create_meeting_bot",
    description: "Send a MeetFlow recording bot to join a live or scheduled meeting URL. Requires confirmed=true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        meetingUrl: { type: Type.STRING, description: "Google Meet, Zoom, or Microsoft Teams URL" },
        title: { type: Type.STRING, description: "Optional meeting title" },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms" },
      },
      required: ["meetingUrl"],
    },
  },
  {
    name: "reschedule_meeting",
    description: "Reschedule an existing meeting on Google Calendar and MeetFlow. Requires confirmed=true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        meetingId: { type: Type.STRING, description: "MeetFlow meeting ID" },
        newStartIso: { type: Type.STRING, description: "New ISO 8601 start time" },
        durationMin: { type: Type.NUMBER, description: "Duration in minutes (default 30)" },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms" },
      },
      required: ["meetingId", "newStartIso"],
    },
  },
  {
    name: "cancel_meeting",
    description: "Cancel a scheduled meeting on Google Calendar and MeetFlow. Requires confirmed=true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        meetingId: { type: Type.STRING, description: "MeetFlow meeting ID" },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms" },
      },
      required: ["meetingId"],
    },
  },
  {
    name: "create_tasks",
    description: "Create one or more action items/tasks in MeetFlow (and sync to connected PM tools). Requires confirmed=true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              ownerEmail: { type: Type.STRING },
              dueDate: { type: Type.STRING, description: "YYYY-MM-DD" },
              priority: { type: Type.STRING, description: "low | medium | high" },
            },
            required: ["title"],
          },
        },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms" },
      },
      required: ["tasks"],
    },
  },
  {
    name: "create_meeting_notes",
    description: "Generate structured full notes for a meeting by ID.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        meetingId: { type: Type.STRING, description: "MeetFlow meeting ID" },
      },
      required: ["meetingId"],
    },
  },
  {
    name: "send_notification",
    description: "Send a notification or summary via Email/Gmail, Slack, or in-app inbox. Requires confirmed=true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        channel: { type: Type.STRING, description: "email | slack | inbox" },
        toEmail: { type: Type.STRING, description: "Recipient email (for email or inbox)" },
        subject: { type: Type.STRING, description: "Subject line" },
        message: { type: Type.STRING, description: "Message body" },
        meetingId: { type: Type.STRING, description: "Optional meetingId for Slack summary" },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms" },
      },
      required: ["channel", "message"],
    },
  },
];

for (const d of GEMINI_TOOL_DECLARATIONS) {
  if (d.name === "create_meeting" || d.name === "reschedule_meeting" || d.name === "log_ledger_entry") {
    (d.parameters!.properties as Record<string, unknown>).approvalId = { type: Type.STRING, description: "The approvalId from an earlier needsApproval result, once it has been approved." };
  }
  if (d.name === "create_meeting") {
    (d.parameters!.properties as Record<string, unknown>).allowDuplicate = { type: Type.BOOLEAN, description: "Set true only if the user says they really want a second meeting with the same title and time." };
  }
}
GEMINI_TOOL_DECLARATIONS.push({
  name: "check_approval_status",
  description: "Check whether a second person has approved or rejected a request that needed approval.",
  parameters: { type: Type.OBJECT, properties: { approvalId: { type: Type.STRING, description: "The approvalId from the needsApproval result" } }, required: ["approvalId"] },
});

GEMINI_TOOL_DECLARATIONS.push({
  name: "repurpose_meeting",
  description: "Rewrite a processed meeting's notes for a different audience, language and channel (for example a Hinglish WhatsApp message for a customer, or a Tamil email for a client). Returns the text; it does not send anything. Read it aloud or offer to send it with send_notification.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      meetingId: { type: Type.STRING },
      audience: { type: Type.STRING, description: `One of: ${Object.keys(AUDIENCES).join(", ")}` },
      language: { type: Type.STRING, description: `One of: ${Object.keys(LANGUAGES).join(", ")}` },
      channel: { type: Type.STRING, description: `One of: ${Object.keys(CHANNELS).join(", ")}` },
    },
    required: ["meetingId"],
  },
});
GEMINI_TOOL_DECLARATIONS.push(
  {
    name: "log_ledger_entry",
    description: "Record a spoken business transaction in the ledger: a delivery, sale, payment, expense, field visit, claim or compliance check. Needs confirmed=true plus the confirmationToken after the user hears the read-back. Entries over the limits need a second person's approval.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: { type: Type.STRING, description: `One of: ${LEDGER_KINDS.join(", ")}` },
        party: { type: Type.STRING, description: "Customer, supplier, worker or site the entry is about" },
        item: { type: Type.STRING, description: "What was delivered, sold or checked (not needed for payments and expenses)" },
        quantity: { type: Type.NUMBER, description: "How many" },
        unit: { type: Type.STRING, description: "boxes, kg, litres, pieces ..." },
        amountInr: { type: Type.NUMBER, description: "Amount in Indian rupees, if spoken" },
        note: { type: Type.STRING, description: "Anything else worth keeping" },
        heardConfidence: { type: Type.STRING, description: "high, medium or low: how sure you are you heard names and numbers correctly. Use low for noisy or unclear audio." },
        allowDuplicate: { type: Type.BOOLEAN, description: "Only true if the user says they really want the same entry again" },
        confirmed: { type: Type.BOOLEAN, description: "Must be true only after the user confirms" },
      },
      required: ["party"],
    },
  },
  {
    name: "ledger_summary",
    description: "Totals and the most recent ledger entries, optionally for one party or kind, for today or the last N days.",
    parameters: { type: Type.OBJECT, properties: { party: { type: Type.STRING }, kind: { type: Type.STRING }, days: { type: Type.NUMBER, description: "Look back this many days (default 1)" } } },
  },
);

const WRITE_TOOLS = new Set(["log_ledger_entry", "create_meeting", "create_meeting_bot", "reschedule_meeting", "cancel_meeting", "create_tasks", "send_notification"]);
for (const d of GEMINI_TOOL_DECLARATIONS) {
  if (WRITE_TOOLS.has(d.name!)) {
    (d.parameters!.properties as Record<string, unknown>).confirmationToken = { type: Type.STRING, description: "The confirmationToken returned by the first (unconfirmed) call. Required with confirmed=true." };
  }
}
GEMINI_TOOL_DECLARATIONS.push({
  name: "undo_last_action",
  description: "Undo the most recent meeting or task change made by voice in the last 30 minutes (created meeting, rescheduled meeting, cancelled meeting, created tasks). Sent notifications and emails cannot be undone. Requires confirmed=true plus the confirmationToken.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      confirmed: { type: Type.BOOLEAN, description: "Must be true only after user confirms" },
      confirmationToken: { type: Type.STRING, description: "Token from the first call" },
    },
  },
});

/** Escape text the model or user supplied before putting it in an HTML email. */
const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A member of this workspace by email, or null. Never looks outside the workspace, so it can't be used to find out who has an account. */
export async function workspaceMemberByEmail(workspaceId: string, email: string) {
  const m = await db.membership.findFirst({ where: { workspaceId, user: { email: email.trim().toLowerCase() } }, select: { userId: true } });
  return m ? { id: m.userId } : null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Plan2 = { start: Date; dur: number; attendees: string[]; title: string; ignoreWindow?: { start: Date; end: Date }; checkDuplicate?: boolean };

/** Things that make a request unsafe or unclear. Returns the first problem as a result for the model to speak, or null. */
async function meetingException(ctx: ToolCtx, p: Plan2, args: Record<string, any>) {
  const bad = p.attendees.filter((a) => !EMAIL_RE.test(a));
  if (bad.length) return { ok: false, exception: "unclear_attendee", detail: `These do not look like email addresses: ${bad.join(", ")}.`, instruction: "Ask the user to spell the email address letter by letter, then try again." };
  if (p.start.getTime() < Date.now() - 5 * 60_000) return { ok: false, exception: "time_in_past", detail: `${p.start.toISOString()} is already in the past.`, instruction: "Ask the user which day they meant." };

  if (p.checkDuplicate && args.allowDuplicate !== true) {
    const lo = new Date(p.start.getTime() - 30 * 60_000), hi = new Date(p.start.getTime() + 30 * 60_000);
    const dupe = await db.meeting.findFirst({ where: { workspaceId: ctx.workspaceId, status: "SCHEDULED", title: { equals: p.title, mode: "insensitive" }, scheduledAt: { gte: lo, lte: hi } } });
    if (dupe) return { ok: false, exception: "possible_duplicate", detail: `A meeting called "${dupe.title}" is already booked at about this time.`, existingMeetingId: dupe.id, instruction: "Ask whether they want to keep the existing one, move it, or really create a second one (then set allowDuplicate=true)." };
  }

  const people = [...new Set([ctx.userEmail, ...p.attendees].filter((e): e is string => !!e))];
  try {
    const end = new Date(p.start.getTime() + p.dur * 60_000);
    const busyMap = (await checkCalendarAvailability(ctx.workspaceId, people, p.start, end)) ?? {};
    const busy: { who: string; start: string; end: string }[] = [];
    for (const [who, windows] of Object.entries(busyMap)) {
      for (const w of windows) {
        const ws = new Date(w.start).getTime(), we = new Date(w.end).getTime();
        if (p.ignoreWindow && ws === p.ignoreWindow.start.getTime() && we === p.ignoreWindow.end.getTime()) continue;
        if (ws < end.getTime() && we > p.start.getTime()) busy.push({ who, ...w });
      }
    }
    if (busy.length) {
      const free = (await findCommonSlots(ctx.workspaceId, people, p.dur, p.start, new Date(p.start.getTime() + 3 * 24 * 3600_000), 3, (d) => evaluateMeetingPolicy(d, p.dur).length === 0).catch(() => [])) ?? [];
      return { ok: false, exception: "calendar_conflict", detail: `${[...new Set(busy.map((b) => b.who))].join(", ")} ${busy.length > 1 ? "are" : "is"} busy then.`, busy, suggestedSlots: free, instruction: "Tell the user who is busy and offer the suggested slots." };
    }
  } catch (e) {
    console.warn("[gemini] conflict check skipped:", (e as Error).message); // calendar not connected: do not block, the create call will say so
  }
  return null;
}

/** If the meeting breaks policy, return what to tell the user (and open an approval request). Null when it may go ahead. */
async function approvalGate(ctx: ToolCtx, tool: string, args: Record<string, any>, p: Plan2, summary: string, reasonsOverride?: string[]) {
  const reasons = reasonsOverride ?? evaluateMeetingPolicy(p.start, p.dur);
  if (!reasons.length) return { gate: null as null, approvalId: null as string | null };
  const hash = argsHash(args);
  if (typeof args.approvalId === "string") {
    const a = await getApproval(ctx.workspaceId, args.approvalId);
    if (!a) return { gate: { ok: false, exception: "approval_not_found", detail: "That approval request was not found or has expired.", instruction: "Start again without approvalId." }, approvalId: null };
    if (a.hash !== hash || a.tool !== tool || a.requesterId !== ctx.userId) return { gate: { ok: false, exception: "approval_mismatch", detail: "That approval was for different details.", instruction: "Start again without approvalId." }, approvalId: null };
    if (a.state === "pending") return { gate: { ok: true, needsApproval: true, approvalId: a.id, status: "pending", reasons, instruction: "Still waiting for a second person. Tell the user and offer to check again later." }, approvalId: null };
    if (a.state === "rejected") return { gate: { ok: false, exception: "approval_rejected", detail: `Rejected${a.note ? `: ${a.note}` : "."}`, instruction: "Tell the user and offer a time inside policy." }, approvalId: null };
    if (a.state === "used") return { gate: { ok: false, exception: "approval_used", detail: "That approval was already used.", instruction: "Start again without approvalId." }, approvalId: null };
    return { gate: null, approvalId: a.id };
  }
  const approvers = await approverIds(ctx.workspaceId, ctx.userId).catch(() => [] as string[]);
  if (!approvers.length) return { gate: { ok: false, exception: "no_approver", detail: `${reasons.join(" ")} It needs a second person to approve, but this workspace has no other admin.`, instruction: "Offer a time inside policy, or tell the user to add another admin." }, approvalId: null };
  const r = await requestApproval(ctx, { tool, hash, reasons, summary }, approvers);
  return { gate: { ok: true, needsApproval: true, approvalId: r.id, status: "pending", reasons, instruction: "Tell the user a second person (an admin) must approve this, and give the reasons. Do not ask them to confirm yet. Offer to check back with check_approval_status." }, approvalId: null };
}

function needWrite(ctx: ToolCtx) {
  if (!hasRole(ctx.role, "MEMBER")) throw new HttpError(403, "Member role required for this action");
}

/** Says who has not connected their own calendar, so the agent never presents a guess as everyone's availability. */
async function coverageNote(workspaceId: string, emails: string[]) {
  try {
    const c = await calendarCoverage(workspaceId, emails);
    if (!c.notConnected.length) return { allCalendarsChecked: true };
    return {
      allCalendarsChecked: false,
      notConnected: c.notConnected,
      instruction: `Tell the user that ${c.notConnected.join(", ")} ${c.notConnected.length > 1 ? "have" : "has"} not connected a calendar, so their availability is not included. Offer to ask them to connect it in Integrations, or to confirm the time with them directly.`,
    };
  } catch {
    return {};
  }
}

/** Runs a voice tool. A missing Google connection becomes a spoken-friendly exception instead of a 500. */
export async function executeGeminiTool(ctx: ToolCtx, name: string, args: Record<string, any> = {}): Promise<unknown> {
  try {
    return await runGeminiTool(ctx, name, args);
  } catch (e) {
    if (e instanceof Error && /is not connected for this workspace/i.test(e.message)) {
      return {
        ok: false,
        exception: "calendar_not_connected",
        detail: "Google Calendar is not connected for this workspace.",
        instruction: "Tell the user in one short sentence that Google Calendar is not connected yet and they can connect it in Integrations. Do not retry.",
      };
    }
    throw e;
  }
}

async function runGeminiTool(ctx: ToolCtx, name: string, args: Record<string, any> = {}): Promise<unknown> {
  switch (name) {
    case "search_meetings": {
      const ans = await askMeetings({
        workspaceId: ctx.workspaceId,
        question: String(args.query ?? ""),
        sinceDays: typeof args.sinceDays === "number" ? args.sinceDays : null,
      });
      if (ans.tokens > 0) {
        await recordGeminiUsage({ workspaceId: ctx.workspaceId, userId: ctx.userId, kind: "chat", outputTokens: ans.tokens });
      }
      return {
        answer: ans.answer,
        confidence: ans.confidence,
        meetingsSearched: ans.meetingsSearched,
        sources: ans.sources.slice(0, 4).map((s) => ({ meetingId: s.meetingId, title: s.title, date: s.startedAt.toISOString().slice(0, 10), excerpt: s.text.slice(0, 240) })),
      };
    }

    case "search_enterprise_knowledge": {
      const query = String(args.query ?? "");
      const hits = await searchKnowledgeSemantic(ctx.workspaceId, query, 5);
      if (hits.length) {
        return { source: "workspace_knowledge", hits: hits.map((h) => ({ doc: h.doc, score: Number(h.score.toFixed(2)), excerpt: h.text.slice(0, 400) })) };
      }
      if (args.useGoogleSearch) {
        const g = await geminiChat(
          [
            { role: "system", content: "Answer concisely in 2-3 sentences using Google Search grounding." },
            { role: "user", content: query },
          ],
          { maxTokens: 512, googleSearch: true },
        );
        await recordGeminiUsage({ workspaceId: ctx.workspaceId, userId: ctx.userId, kind: "grounding", inputTokens: g.inputTokens, outputTokens: g.outputTokens });
        return { source: "google_search_grounding", answer: g.text, groundingSources: g.groundingSources ?? [] };
      }
      return { source: "workspace_knowledge", hits: [], message: "No matching documents found in workspace knowledge base." };
    }

    case "check_calendar_availability": {
      const emails = Array.isArray(args.emails) ? args.emails.map(String) : [];
      const busy = await checkCalendarAvailability(ctx.workspaceId, emails, new Date(args.timeMin), new Date(args.timeMax));
      return { busy, ...(await coverageNote(ctx.workspaceId, emails)) };
    }

    case "find_common_slots": {
      const emails = Array.isArray(args.emails) ? args.emails.map(String) : [];
      const durationMin = Number(args.durationMin) || 30;
      const slots = await findCommonSlots(ctx.workspaceId, emails, durationMin, new Date(args.timeMin), new Date(args.timeMax), 5, (d) => evaluateMeetingPolicy(d, durationMin).length === 0);
      return { durationMin, slots, ...(await coverageNote(ctx.workspaceId, emails)) };
    }

    case "prepare_meeting": {
      const topic = String(args.topic ?? "");
      const [tasks, decisions, knowledge] = await Promise.all([
        db.task.findMany({ where: { workspaceId: ctx.workspaceId, status: { in: ["TODO", "IN_PROGRESS"] } }, orderBy: { due: "asc" }, take: 8, select: { id: true, title: true, ownerName: true, due: true, priority: true } }),
        db.decision.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { createdAt: "desc" }, take: 5, select: { text: true, decidedBy: true, createdAt: true } }),
        searchKnowledgeSemantic(ctx.workspaceId, topic, 3),
      ]);
      return { topic, openTasks: tasks, recentDecisions: decisions, relevantKnowledge: knowledge.map((k) => ({ doc: k.doc, excerpt: k.text.slice(0, 250) })) };
    }

    case "create_meeting": {
      needWrite(ctx);
      const start = new Date(args.startIso);
      const dur = Number(args.durationMin) || 30;
      const end = new Date(start.getTime() + dur * 60_000);
      const attendees = Array.isArray(args.attendees) ? args.attendees.map(String) : [];
      if (Number.isNaN(start.getTime())) return { ok: false, error: "That start time could not be understood. Ask the user to repeat the date and time." };
      const summary = `Create meeting "${args.title}" on ${start.toISOString()} for ${dur} minutes${attendees.length ? ` with ${attendees.join(", ")}` : ""}, with a Google Meet link.`;
      const plan = { start, dur, attendees, title: String(args.title), checkDuplicate: true };
      const problem = await meetingException(ctx, plan, args);
      if (problem) return problem;
      const ap = await approvalGate(ctx, name, args, plan, summary);
      if (ap.gate) return ap.gate;
      const gate = await confirmGate(ctx, name, args, ap.approvalId ? `${summary} (Approved by a second person.)` : summary);
      if (gate) return gate;
      let cal: { eventId: string; htmlLink: string | null; meetUrl: string | null } | null = null;
      try {
        cal = await createCalendarEvent(ctx.workspaceId, { title: String(args.title), start, end, attendees, description: args.description ? String(args.description) : undefined, addMeet: true }, ctx.userId);
      } catch (e) {
        console.warn("[gemini.create_meeting] calendar create failed, creating local meeting:", (e as Error).message);
      }
      const id = crypto.randomUUID();
      const bot = !!(args.enableBot && cal?.meetUrl && botProvider());
      const botInfo = bot ? await startBot({ meetingId: id, meetingUrl: cal!.meetUrl!, joinAt: start, workspaceId: ctx.workspaceId }) : { botId: null, botProvider: null };
      const m = await db.meeting.create({
        data: {
          id,
          workspaceId: ctx.workspaceId,
          organizerId: ctx.userId,
          title: String(args.title),
          source: "BOT",
          status: "SCHEDULED",
          scheduledAt: start,
          startedAt: start,
          meetingUrl: cal?.meetUrl ?? null,
          calendarEventId: cal?.eventId ?? null,
          calendarUrl: cal?.htmlLink ?? null,
          attendees: attendees.map((email) => ({ email, name: null, status: null })) as never,
          botEnabled: bot,
          botId: botInfo.botId,
          botProvider: botInfo.botProvider,
        },
      });
      await audit(ctx.workspaceId, ctx.userId, "meeting.scheduled", "meeting", m.id, { via: "gemini_live", calendarEventId: cal?.eventId ?? null });
      await recordUndoable(ctx, name, { kind: "delete_created_meeting", meetingId: m.id, calendarEventId: cal?.eventId ?? null, title: m.title });
      if (ap.approvalId) await markApprovalUsed(ctx.workspaceId, ap.approvalId, ctx.userId);
      return {
        ok: true, meetingId: m.id, title: m.title, start: start.toISOString(), meetUrl: cal?.meetUrl ?? null, calendarLink: cal?.htmlLink ?? null,
        calendarSynced: !!cal,
        ...(cal ? {} : { warning: "Saved in MeetFlow but the Google Calendar invite could NOT be created. Tell the user." }),
      };
    }

    case "create_meeting_bot": {
      needWrite(ctx);
      const gate = await confirmGate(ctx, name, args, `Send MeetFlow recording bot to ${args.meetingUrl}.`);
      if (gate) return gate;
      const id = crypto.randomUUID();
      const started = await startBot({ meetingId: id, meetingUrl: String(args.meetingUrl), workspaceId: ctx.workspaceId });
      const m = await db.meeting.create({
        data: {
          id,
          workspaceId: ctx.workspaceId,
          organizerId: ctx.userId,
          title: String(args.title || "Live Meeting"),
          source: "BOT",
          status: "SCHEDULED",
          startedAt: new Date(),
          scheduledAt: new Date(),
          meetingUrl: String(args.meetingUrl),
          botEnabled: true,
          botId: started.botId,
          botProvider: started.botProvider,
        },
      });
      await audit(ctx.workspaceId, ctx.userId, "bot.dispatched", "meeting", m.id, { via: "gemini_live" });
      return { ok: true, meetingId: m.id, botProvider: started.botProvider };
    }

    case "reschedule_meeting": {
      needWrite(ctx);
      const m = await db.meeting.findFirst({ where: { id: String(args.meetingId), workspaceId: ctx.workspaceId } });
      if (!m) throw new HttpError(404, "Meeting not found");
      const start = new Date(args.newStartIso);
      const dur = Number(args.durationMin) || 30;
      const end = new Date(start.getTime() + dur * 60_000);
      if (Number.isNaN(start.getTime())) return { ok: false, error: "That start time could not be understood. Ask the user to repeat the date and time." };
      const prevStart = m.scheduledAt ?? m.startedAt;
      const prevEnd = new Date(prevStart.getTime() + (m.durationSec ?? 1800) * 1000);
      const rsummary = `Reschedule "${m.title}" to ${start.toISOString()} (${dur} min).`;
      const rattendees = (Array.isArray(m.attendees) ? (m.attendees as any[]) : []).map((a) => String(a?.email ?? "")).filter(Boolean);
      const rplan = { start, dur, attendees: rattendees, title: m.title, ignoreWindow: { start: prevStart, end: prevEnd } };
      const rproblem = await meetingException(ctx, rplan, args);
      if (rproblem) return rproblem;
      const rap = await approvalGate(ctx, name, args, rplan, rsummary);
      if (rap.gate) return rap.gate;
      const gate = await confirmGate(ctx, name, args, rap.approvalId ? `${rsummary} (Approved by a second person.)` : rsummary);
      if (gate) return gate;
      if (m.calendarEventId) await rescheduleCalendarEvent(ctx.workspaceId, m.calendarEventId, start, end, ctx.userId);
      await db.meeting.update({ where: { id: m.id }, data: { scheduledAt: start, startedAt: start } });
      await audit(ctx.workspaceId, ctx.userId, "meeting.rescheduled", "meeting", m.id, { via: "gemini_live", start: start.toISOString() });
      await recordUndoable(ctx, name, { kind: "restore_time", meetingId: m.id, calendarEventId: m.calendarEventId, title: m.title, prevStart: prevStart.toISOString(), prevEnd: prevEnd.toISOString() });
      if (rap.approvalId) await markApprovalUsed(ctx.workspaceId, rap.approvalId, ctx.userId);
      return { ok: true, meetingId: m.id, newStart: start.toISOString() };
    }

    case "cancel_meeting": {
      needWrite(ctx);
      const m = await db.meeting.findFirst({ where: { id: String(args.meetingId), workspaceId: ctx.workspaceId } });
      if (!m) throw new HttpError(404, "Meeting not found");
      // Deleting a meeting also deletes its transcript, notes and comments, so a voice command may only cancel one that has not happened yet.
      if (m.status !== "SCHEDULED") {
        return { ok: false, error: `"${m.title}" has already been recorded or processed, so it cannot be cancelled by voice. Tell the user to remove it from the web app.` };
      }
      const gate = await confirmGate(ctx, name, args, `Cancel meeting "${m.title}" scheduled for ${m.scheduledAt?.toISOString() ?? "soon"}.`);
      if (gate) return gate;
      const when = m.scheduledAt ?? m.startedAt;
      const snapshot = { title: m.title, type: m.type, source: m.source, organizerId: m.organizerId, scheduledAt: when.toISOString(), durationSec: m.durationSec, meetingUrl: m.meetingUrl, botEnabled: m.botEnabled, attendees: m.attendees };
      if (m.calendarEventId) await cancelCalendarEvent(ctx.workspaceId, m.calendarEventId, ctx.userId);
      await db.meeting.delete({ where: { id: m.id } });
      await recordUndoable(ctx, name, {
        kind: "restore_meeting", title: m.title, snapshot, start: when.toISOString(),
        end: new Date(when.getTime() + (m.durationSec ?? 1800) * 1000).toISOString(),
        attendees: (Array.isArray(m.attendees) ? (m.attendees as any[]) : []).map((a) => String(a?.email ?? "")).filter(Boolean),
      });
      await audit(ctx.workspaceId, ctx.userId, "meeting.cancelled", "meeting", m.id, { via: "gemini_live" });
      return { ok: true, cancelledMeetingId: m.id, title: m.title };
    }

    case "create_tasks": {
      needWrite(ctx);
      const list = Array.isArray(args.tasks) ? args.tasks : [];
      const gate = await confirmGate(ctx, name, args, `Create ${list.length} task(s): ${list.map((t: any) => `"${t.title}"${t.ownerEmail ? ` for ${t.ownerEmail}` : ""}`).join("; ")}.`);
      if (gate) return gate;
      const keyCtx = { workspaceId: ctx.workspaceId, keyId: "gemini-live", scopes: ["read", "write"] as ("read" | "write")[], plan: ctx.plan, actorId: ctx.userId };
      const created = [];
      for (const t of list) {
        const res = await svc.createTask(keyCtx, {
          title: String(t.title),
          owner_email: t.ownerEmail ? String(t.ownerEmail) : null,
          due_date: t.dueDate ? String(t.dueDate) : null,
          priority: (t.priority ? String(t.priority).toUpperCase() : "MEDIUM") as "LOW" | "MEDIUM" | "HIGH",
          status: "TODO",
        });
        created.push(res);
      }
      await recordUndoable(ctx, name, { kind: "delete_created_tasks", taskIds: created.map((c: any) => String(c.id)), titles: list.map((t: any) => String(t.title)) });
      return { ok: true, createdCount: created.length, tasks: created };
    }

    case "create_meeting_notes": {
      const m = await db.meeting.findFirst({ where: { id: String(args.meetingId), workspaceId: ctx.workspaceId } });
      if (!m) throw new HttpError(404, "Meeting not found");
      const notes = await generateFullNotes(m.id, ctx.workspaceId);
      return { ok: true, meetingId: m.id, notes };
    }

    case "send_notification": {
      needWrite(ctx);
      const channel = String(args.channel ?? "inbox");
      const gate = await confirmGate(ctx, name, args, `Send ${channel} notification${args.toEmail ? ` to ${args.toEmail}` : ""}: "${String(args.message).slice(0, 120)}". This cannot be undone.`);
      if (gate) return gate;
      if (channel === "email") {
        const to = String(args.toEmail ?? ctx.userEmail ?? "");
        if (!to) throw new HttpError(400, "Recipient email required");
        await sendWorkspaceEmail(ctx.workspaceId, to, String(args.subject || "MeetFlow Notification"), `<p>${escapeHtml(String(args.message))}</p>`);
        return { ok: true, channel: "email", to };
      }
      if (channel === "slack" && args.meetingId) {
        const m = await db.meeting.findFirst({ where: { id: String(args.meetingId), workspaceId: ctx.workspaceId } });
        if (m) {
          const count = await db.task.count({ where: { meetingId: m.id } });
          await postMeetingSummary(ctx.workspaceId, m, count);
          return { ok: true, channel: "slack", meetingId: m.id };
        }
      }
      const targetUser = args.toEmail ? await workspaceMemberByEmail(ctx.workspaceId, String(args.toEmail)) : { id: ctx.userId };
      if (!targetUser) throw new HttpError(404, "No member of this workspace has that email");
      await notifyUser({ workspaceId: ctx.workspaceId, userId: targetUser.id, type: "system", text: String(args.message), href: "/dashboard", email: false });
      return { ok: true, channel: "inbox", userId: targetUser.id };
    }

    case "check_approval_status": {
      const a = await getApproval(ctx.workspaceId, String(args.approvalId ?? ""));
      if (!a || a.requesterId !== ctx.userId) return { ok: false, error: "No approval request with that id for you, or it has expired." };
      const next: Record<string, string> = {
        pending: "Still waiting. Tell the user nobody has decided yet.",
        approved: "Approved. Call the original tool again with the same arguments plus approvalId, then read it back for confirmation as usual.",
        rejected: `Rejected${a.note ? `: ${a.note}` : ""}. Tell the user and offer a time inside policy.`,
        used: "Already used.",
        not_found: "Not found.",
      };
      return { ok: true, approvalId: a.id, status: a.state, reasons: a.reasons, instruction: next[a.state] };
    }

    case "repurpose_meeting": {
      const audience = isAudience(args.audience) ? args.audience : "team";
      const language = isLanguage(args.language) ? args.language : "english";
      const channel = isChannel(args.channel) ? args.channel : "slack";
      const out = await repurposeMeeting(ctx.workspaceId, String(args.meetingId), { audience, language, channel });
      return { ok: true, ...out, instruction: "Read or show this text. Nothing has been sent. Offer to send it only if the user asks." };
    }

    case "log_ledger_entry": {
      needWrite(ctx);
      const { entry, missing } = normalizeLedger(args);
      if (missing.length) return { ok: false, exception: "incomplete", detail: `Missing: ${missing.join("; ")}.`, instruction: "Ask the user for the missing detail in one short question. Do not guess it." };
      if (String(args.heardConfidence ?? "").toLowerCase() === "low") {
        return { ok: false, exception: "low_confidence", detail: "The audio was unclear, so names or numbers may be wrong.", instruction: `Say what you think you heard (${describeLedger(entry)}) and ask the user to repeat it clearly. Call again with heardConfidence medium or high once they have.` };
      }
      if (args.allowDuplicate !== true) {
        const recent = await db.auditLog.findMany({ where: { workspaceId: ctx.workspaceId, action: "ledger.entry", createdAt: { gte: new Date(Date.now() - 15 * 60_000) } }, orderBy: { createdAt: "desc" }, take: 20 });
        const dup = recent.find((r) => { const m = r.meta as any; return !m?.voided && sameEntry(m?.entry ?? {}, entry); });
        if (dup) return { ok: false, exception: "duplicate", detail: "The same entry was recorded in the last 15 minutes.", instruction: "Tell the user it looks like a duplicate and ask if they really want it again. If yes, call again with allowDuplicate=true." };
      }
      const summary = describeLedger(entry);
      const ap = await approvalGate(ctx, name, args, { start: new Date(), dur: 0, attendees: [], title: "" }, summary, ledgerPolicyReasons(entry));
      if (ap.gate) return ap.gate;
      const gate = await confirmGate(ctx, name, args, ap.approvalId ? `${summary} (Approved by a second person.)` : summary);
      if (gate) return gate;
      const row = await db.auditLog.create({ data: { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "ledger.entry", entity: "ledger", meta: { entry, via: "voice", confidence: String(args.heardConfidence ?? "high") } as never } });
      await recordUndoable(ctx, name, { kind: "void_ledger_entry", entryId: row.id, summary });
      if (ap.approvalId) await markApprovalUsed(ctx.workspaceId, ap.approvalId, ctx.userId);
      return { ok: true, entryId: row.id, recorded: summary, instruction: "Confirm to the user by voice in one short sentence what was recorded. Mention they can say undo." };
    }

    case "ledger_summary": {
      const days = Math.min(Math.max(Number(args.days) || 1, 1), 90);
      const rows = await db.auditLog.findMany({ where: { workspaceId: ctx.workspaceId, action: "ledger.entry", createdAt: { gte: new Date(Date.now() - days * 86_400_000) } }, orderBy: { createdAt: "desc" }, take: 300 });
      let list = rows.map((r) => ({ id: r.id, at: r.createdAt.toISOString(), ...((r.meta as any)?.entry as LedgerEntry), voided: !!(r.meta as any)?.voided })).filter((e) => !e.voided);
      if (args.party) list = list.filter((e) => e.party.toLowerCase().includes(String(args.party).toLowerCase()));
      if (args.kind) list = list.filter((e) => e.kind === String(args.kind));
      const totalAmount = list.reduce((a, e) => a + (e.amountInr ?? 0), 0);
      const byKind: Record<string, { entries: number; quantity: number; amountInr: number }> = {};
      for (const e of list) { const k = (byKind[e.kind] ??= { entries: 0, quantity: 0, amountInr: 0 }); k.entries++; k.quantity += e.quantity ?? 0; k.amountInr += e.amountInr ?? 0; }
      return { ok: true, days, count: list.length, totalAmountInr: totalAmount, byKind, recent: list.slice(0, 8).map((e) => describeLedger(e)) };
    }

    case "undo_last_action": {
      needWrite(ctx);
      const last = await lastUndoable(ctx);
      if (!last) return { ok: false, error: "Nothing to undo. Only changes made by voice in the last 30 minutes can be undone, and sent notifications cannot be." };
      const gate = await confirmGate(ctx, name, { ...args, journal: last.id }, describeUndo(last.step));
      if (gate) return gate;
      await runUndo(ctx, last.step);
      await markUndone(ctx, last.id);
      await audit(ctx.workspaceId, ctx.userId, "gemini.undo", "gemini", last.id, { tool: last.tool });
      return { ok: true, undone: describeUndo(last.step) };
    }

    default:
      throw new HttpError(400, `Unknown Gemini tool: ${name}`);
  }
}

async function runUndo(ctx: ToolCtx, step: UndoStep) {
  switch (step.kind) {
    case "delete_created_meeting": {
      if (step.calendarEventId) await cancelCalendarEvent(ctx.workspaceId, step.calendarEventId, ctx.userId);
      await db.meeting.deleteMany({ where: { id: step.meetingId, workspaceId: ctx.workspaceId, status: "SCHEDULED" } });
      return;
    }
    case "restore_time": {
      const start = new Date(step.prevStart);
      if (step.calendarEventId) await rescheduleCalendarEvent(ctx.workspaceId, step.calendarEventId, start, new Date(step.prevEnd), ctx.userId);
      await db.meeting.updateMany({ where: { id: step.meetingId, workspaceId: ctx.workspaceId }, data: { scheduledAt: start, startedAt: start } });
      return;
    }
    case "restore_meeting": {
      const snap = step.snapshot as any;
      let cal: { eventId: string; htmlLink: string | null; meetUrl: string | null } | null = null;
      try {
        cal = await createCalendarEvent(ctx.workspaceId, { title: step.title, start: new Date(step.start), end: new Date(step.end), attendees: step.attendees, addMeet: true }, ctx.userId);
      } catch (e) {
        console.warn("[gemini.undo] calendar re-create failed:", (e as Error).message);
      }
      await db.meeting.create({
        data: {
          workspaceId: ctx.workspaceId, organizerId: snap.organizerId ?? null, title: step.title, type: snap.type ?? "general", source: snap.source ?? "BOT", status: "SCHEDULED",
          scheduledAt: new Date(step.start), startedAt: new Date(step.start), durationSec: snap.durationSec ?? null,
          meetingUrl: cal?.meetUrl ?? snap.meetingUrl ?? null, calendarEventId: cal?.eventId ?? null, calendarUrl: cal?.htmlLink ?? null,
          botEnabled: false, attendees: snap.attendees ?? [],
        },
      });
      return;
    }
    case "void_ledger_entry": {
      const row = await db.auditLog.findFirst({ where: { id: step.entryId, workspaceId: ctx.workspaceId, action: "ledger.entry" } });
      if (row) await db.auditLog.update({ where: { id: row.id }, data: { meta: { ...(row.meta as object), voided: true, voidedAt: new Date().toISOString() } as never } });
      return;
    }
    case "delete_created_tasks": {
      await db.task.deleteMany({ where: { id: { in: step.taskIds }, workspaceId: ctx.workspaceId } });
      return;
    }
  }
}
