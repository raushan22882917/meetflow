import { db } from "./db";
import { processMeeting } from "./pipeline";
import { notifyUser } from "./notify-inbox";
import { pushTaskToPm, pushTaskUpdate } from "./integrations/sync";
import { postMeetingSummary } from "./comms/slack";
import { postTeamsSummary } from "./comms/teams";
import { postSummaryEverywhere } from "./comms/hooks";
import { sendEmail } from "./comms/email";
import { notifyTaskOwner } from "./comms/notify";
import { ingestBotTranscript } from "./bot/recall";
import { emitEvent } from "./outbound";

/** Job bodies. Wired to Inngest in src/inngest/functions.ts, or run in-process in dev (lib/jobs.ts). */
export const handlers = {
  "meeting/process": async ({ meetingId }: { meetingId: string }) => processMeeting(meetingId),

  "task/approved": async ({ taskId }: { taskId: string }) => {
    await pushTaskToPm(taskId);
    const t = await db.task.findUnique({ where: { id: taskId } });
    if (t?.ownerId && t.status === "TODO") { await notifyTaskOwner(t, "New task assigned to you"); await notifyUser({ workspaceId: t.workspaceId, userId: t.ownerId, type: "assigned", text: `New task for you: ${t.title}`, href: "/tasks", email: false }).catch(() => {}); }
  },

  "bot/transcript": async ({ botId }: { botId: string }) => ingestBotTranscript(botId),

  "webhook/emit": async ({ workspaceId, event, taskId, meetingId }: { workspaceId: string; event: "meeting.processed" | "task.created" | "task.updated" | "task.completed"; taskId?: string; meetingId?: string }) => emitEvent(workspaceId, event, { taskId, meetingId }),

  "task/updated": async ({ taskId, fields }: { taskId: string; fields: string[] }) => {
    await pushTaskUpdate(taskId);
    if (fields.includes("owner")) {
      const t = await db.task.findUnique({ where: { id: taskId } });
      if (t?.ownerId && t.status === "TODO") { await notifyTaskOwner(t, "A task was assigned to you"); await notifyUser({ workspaceId: t.workspaceId, userId: t.ownerId, type: "assigned", text: `A task was assigned to you: ${t.title}`, href: "/tasks", email: false }).catch(() => {}); }
    }
  },

  "meeting/summary": async ({ meetingId }: { meetingId: string }) => {
    const m = await db.meeting.findUnique({ where: { id: meetingId }, include: { tasks: true, organizer: true } });
    if (!m) return;
    const posted = await postMeetingSummary(m.workspaceId, m, m.tasks.length).catch((e) => {
      console.warn("[summary] slack failed", e.message);
      return false;
    });
    await postSummaryEverywhere(m.workspaceId, m, m.tasks.length);
    await postTeamsSummary(m.workspaceId, m, m.tasks.length).catch((e) => console.warn("[summary] teams failed", e.message));
    if (m.organizer?.email) {
      await sendEmail(
        m.organizer.email,
        `Meeting summary: ${m.title}`,
        `<h2>${m.title}</h2><pre style="font-family:inherit;white-space:pre-wrap">${m.summary ?? ""}</pre><p>${m.tasks.length} action items awaiting review. <a href="${process.env.APP_URL}/review">Review now</a></p>`,
      );
    }
    return { slack: posted };
  },
};
