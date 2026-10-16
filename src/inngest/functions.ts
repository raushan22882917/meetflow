import { inngest } from "./client";
import { handlers } from "@/lib/handlers";

const fn = <E extends keyof typeof handlers>(id: string, event: E, retries = 3) =>
  inngest.createFunction({ id, retries, triggers: [{ event }] } as never, async ({ event: ev }: { event: { data: never } }) =>
    (handlers[event] as (d: never) => Promise<unknown>)(ev.data),
  );

export const functions = [
  fn("process-meeting", "meeting/process", 2),
  fn("task-approved", "task/approved"),
  fn("task-updated", "task/updated"),
  fn("meeting-summary", "meeting/summary", 2),
  fn("bot-transcript", "bot/transcript", 4),
  fn("webhook-emit", "webhook/emit", 2),
];

// Scheduled jobs (alternative to the Vercel cron routes in vercel.json — use one or the other).
import { agendaSweep } from "@/lib/agenda";
import { dailyDigestSweep, reminderSweep, retentionSweep, weeklyReportSweep } from "@/lib/followup";
import { syncCalendars } from "@/lib/calendar";
import { pollSweep } from "@/lib/integrations/poll";

const cron = (id: string, schedule: string, run: () => Promise<unknown>) =>
  inngest.createFunction({ id, triggers: [{ cron: schedule }] } as never, async () => run());

functions.push(
  cron("sweep-reminders", "*/15 * * * *", reminderSweep),
  cron("sweep-digest", "*/30 * * * *", dailyDigestSweep),
  cron("sweep-agenda", "*/15 * * * *", agendaSweep),
  cron("sweep-calendar", "*/10 * * * *", syncCalendars),
  cron("sweep-poll", "0 * * * *", pollSweep),
  cron("weekly-report", "0 4 * * 1", weeklyReportSweep),
  cron("retention", "0 2 * * *", retentionSweep),
);
