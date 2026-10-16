import { CATALOG } from "../integrations/catalog";
import { CONNECTIONS } from "../docs-content";
import { BRAND } from "../brand";

export type ConnectPage = { slug: string; name: string; kind: string; title: string; h1: string; description: string; what: string[]; steps: string[]; faqs: { q: string; a: string }[] };

/** What each connection actually syncs. Kept honest: only fields the adapters really send. */
const WHAT: Record<string, string[]> = {
  jira: ["Creates a Jira issue per approved task with summary, description (including the meeting quote), assignee, priority and due date.", "Status changes in Jira (to Done) mark the task done here; reminders stop."],
  notion: ["Adds a row to your tasks database with Name, Status, Owner, Due and Priority (property names are configurable).", "Status changes in Notion sync back."],
  github: ["Opens a GitHub issue with a priority label, assignee and the due date in the body.", "Closing or reopening the issue updates the task here, and the reverse."],
  linear: ["Creates a Linear issue in the chosen team with priority, assignee and due date.", "Workflow state changes (started, completed) sync back."],
  asana: ["Creates an Asana task in the chosen project with assignee and due date, and the priority in the notes.", "Completing the task in Asana completes it here."],
  trello: ["Adds a card to the chosen list with due date and member.", "Marking the card complete or moving it to Done syncs back."],
  clickup: ["Creates a ClickUp task in the chosen list with assignee, priority and due date.", "Status changes sync back."],
  monday: ["Creates an item on the chosen board with owner, status, date and priority columns.", "Status column changes sync back."],
  todoist: ["Creates a Todoist task with priority, due date and (for shared projects) assignee.", "Completing it in Todoist completes it here."],
  sheets: ["Appends one row per task to a Tasks tab: task, owner, due, priority, status, meeting link.", "Edits to the Status column are read back hourly."],
  slack: ["Posts the meeting summary to a channel and DMs each owner their tasks with Done, Snooze, Reassign and Need-help buttons.", "Button clicks update the task everywhere."],
  teams: ["Posts the summary and reminder cards to a Teams channel via an incoming webhook, with Done, Snooze and Need-help links."],
  whatsapp: ["Sends reminders to owners' WhatsApp numbers via Twilio; replying 1, 2 or 3 marks done, snoozes or asks for help."],
  discord: ["Posts summaries and reminders as embeds in a channel with Done, Snooze and Need-help links."],
  gchat: ["Posts summaries and reminder cards to a Google Chat space with action buttons."],
  telegram: ["Sends summaries and reminders to a group or channel with inline Done, Snooze and Need-help buttons."],
  "google-calendar": ["Lists upcoming meetings that have a video link so you can switch the bot on per meeting, and builds agendas for recurring meetings."],
  "outlook-calendar": ["Lists upcoming Outlook meetings that have a video link so you can switch the bot on per meeting."],
};

export const CONNECT_PAGES: ConnectPage[] = CONNECTIONS.filter((c) => WHAT[c.id]).map((c) => {
  const cat = CATALOG.find((x) => x.provider === c.id);
  const name = cat?.label ?? c.name;
  const task = ["Project tool", "Project tool (fallback)"].includes(c.kind);
  const title = task ? `Send meeting action items to ${name} automatically` : c.kind.startsWith("Chat") ? `Meeting summaries and task reminders in ${name}` : `${name} integration`;
  return {
    slug: c.id, name, kind: c.kind, title,
    h1: title,
    description: task
      ? `${BRAND.name} turns meeting transcripts into action items with owners and deadlines and creates them in ${name}, with status synced both ways.`
      : `${BRAND.name} connects to ${name} so your team gets meeting summaries, task reminders and follow-ups where they already work.`,
    what: WHAT[c.id], steps: c.steps,
    faqs: [
      { q: `How do I connect ${name} to ${BRAND.name}?`, a: c.steps.join(" ") },
      { q: `Is the ${name} integration free?`, a: "The Free plan includes one integration of your choice. Pro and Business include all integrations." },
    ],
  };
});
export const connectBySlug = (s: string) => CONNECT_PAGES.find((p) => p.slug === s);
