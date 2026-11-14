import { CATALOG } from "../integrations/catalog";
import { CONNECTIONS } from "../docs-content";
import { BRAND } from "../brand";
import { isEnabled } from "../integrations/enabled";

export type ConnectPage = {
  slug: string; name: string; kind: string; title: string; h1: string; description: string;
  what: string[]; steps: string[];
  /** What you need before connecting. */
  before: string[];
  /** Notemaker field → field in the tool (task tools only). */
  fields?: [string, string][];
  /** What comes back from the tool, and how fast. */
  syncBack: string[];
  /** Honest limits, so nobody is surprised after connecting. */
  limits: string[];
  /** For chat tools: the messages people actually receive. */
  messages?: string[];
  faqs: { q: string; a: string }[];
};

/**
 * Everything below is checked against the adapters in src/lib/integrations and src/lib/comms.
 * If an adapter changes, update its entry here: these pages make public promises.
 */
type Detail = Omit<ConnectPage, "slug" | "name" | "kind" | "title" | "h1" | "description" | "steps" | "faqs"> & { faqs: { q: string; a: string }[] };

const TASK_COMMON = [
  "Only approved tasks are sent. Tasks still waiting in your review queue never leave Notemaker.",
  "Each task goes to your workspace's default task tool, into the project picked for it: the task's project name if it matches, otherwise the project you set per meeting type, otherwise the default project.",
  "Edits you make in Notemaker (title, priority, due date, owner, status) are pushed to the linked item.",
];
const POLL = "An hourly check re-reads the status of open linked tasks, as a safety net if a webhook is missed.";
const REMIND_STOP = "When the item is completed in the tool, the task is marked done here and its reminders stop.";

const DETAILS: Record<string, Detail> = {
  jira: {
    what: ["Creates one Jira issue per approved task, in the project you choose.", "Sets summary, description (with the exact meeting quote and a link back to the meeting), assignee, priority and due date.", "Status changes in Jira come back to Notemaker, and changes in Notemaker move the issue through its workflow."],
    before: ["Jira Cloud and a Jira user who can create issues in the target project.", "A Notemaker admin, on the Pro or Team Pro plan.", "Team members whose Notemaker email matches their Atlassian account email (or map them by hand)."],
    fields: [["Title", "Summary"], ["Description + meeting quote + meeting link", "Description"], ["Priority (low / medium / high)", "Priority (Low / Medium / High)"], ["Owner", "Assignee"], ["Due date", "Due date"]],
    syncBack: ["Jira's status category maps to Notemaker: Done → done, In Progress → in progress, To Do → to do.", REMIND_STOP, `${POLL} For instant updates, add a Jira webhook using the URL shown in Notemaker under Integrations → Jira → Manage.`],
    limits: ["Notemaker connects to the first Jira site your account can access.", "Assignee, due date and title changes made in Jira are not copied back to Notemaker; status is.", "Deleting an issue in Jira does not delete the task in Notemaker.", "The issue type defaults to Task (you can change it under Field mapping)."],
    faqs: [{ q: "Does Notemaker create the Jira webhook for me?", a: "Not yet. Status still comes back through an hourly check. For instant updates, create a webhook in Jira with the URL shown under Integrations → Jira → Manage." }],
  },
  asana: {
    what: ["Creates an Asana task per approved task in your chosen project.", "Sets the name, assignee and due date, and writes the description, meeting quote, priority and meeting link into the notes.", "Completing the task in Asana completes it in Notemaker, and reopening it reopens it."],
    before: ["An Asana workspace and a project for meeting tasks (optional but recommended).", "A Notemaker admin, on the Pro or Team Pro plan.", "Team members whose Notemaker email matches their Asana email (or map them by hand)."],
    fields: [["Title", "Task name"], ["Description + quote + priority + meeting link", "Notes"], ["Default project", "Project"], ["Owner", "Assignee"], ["Due date", "Due date"]],
    syncBack: ["Asana tells Notemaker when a task is completed or reopened through a webhook that Notemaker registers on your default project when you save it.", REMIND_STOP, POLL],
    limits: ["Asana has no built-in priority field, so priority is written as text in the notes.", "Asana only reports done or not done, so “in progress” isn't synced back.", "Only your first Asana workspace is used.", "Assignee and due date changes in Asana are not copied back."],
    faqs: [{ q: "Where does priority show up in Asana?", a: "As a line in the task notes (for example “Priority: high”), because Asana has no standard priority field. The task name, assignee and due date use Asana's own fields." }],
  },
  trello: {
    what: ["Adds a card per approved task to the list you choose.", "Sets the card name, due date and member, and writes the description, meeting quote, priority and meeting link into the card description.", "Marking the due date complete, or moving the card to a Done list, completes the task in Notemaker."],
    before: ["A Trello board with a list for new meeting tasks.", "A Notemaker admin, on the Pro or Team Pro plan.", "A few minutes to map Notemaker members to Trello members (Trello doesn't share email addresses)."],
    fields: [["Title", "Card name"], ["Description + quote + priority + meeting link", "Card description"], ["Due date", "Due date"], ["Owner", "Card member (after mapping)"]],
    syncBack: ["A list named like “Done” or “Complete” (or a completed due date) means done; a list named like “Doing” or “In progress” means in progress.", "Notemaker registers a board webhook when you choose the list, so moves show up straight away.", REMIND_STOP, POLL],
    limits: ["Trello doesn't share members' emails, so owners must be mapped once under Integrations → Trello → Manage → User mapping.", "Priority is written as text in the card description (Trello has no priority field).", "Notemaker marks the due date complete when a task is done; it doesn't move cards between lists for you."],
    faqs: [{ q: "Why aren't Trello cards getting a member?", a: "Trello doesn't share email addresses, so Notemaker can't match people automatically. Open Integrations → Trello → Manage → User mapping and pick the Trello member for each person once." }],
  },
  notion: {
    what: ["Adds a row per approved task to a Notion database you choose.", "Fills Name, Status, Owner, Due and Priority, and puts the description and meeting quote in the page body.", "Status changes in Notion come back to Notemaker."],
    before: ["A Notion tasks database shared with the Notemaker integration.", "Suggested columns: Name (title), Status (status or select), Owner (person), Due (date), Priority (select). Different names can be mapped.", "A Notemaker admin, on the Pro or Team Pro plan."],
    fields: [["Title", "Name (title column)"], ["Status", "Status: Not started / In progress / Done"], ["Owner", "Owner (person)"], ["Due date", "Due (date)"], ["Priority", "Priority: Low / Medium / High"], ["Description + meeting quote", "Page body"]],
    syncBack: ["Status names containing done, complete or closed mean done; progress, doing or review mean in progress.", REMIND_STOP, POLL],
    limits: ["If a column is missing or has a different type, that value is written into the page body instead.", "The Notion row doesn't include a link back to the meeting yet.", "Notemaker doesn't register a Notion webhook automatically, so status comes back through the hourly check.", "Owner, due date and title changes made in Notion are not copied back."],
    faqs: [{ q: "My Notion database uses different column names. Does that work?", a: "Yes. Open Integrations → Notion → Manage → Field mapping and type your column names. Any column that is missing is written into the page body instead, so nothing is lost." }],
  },
  clickup: {
    what: ["Creates a ClickUp task per approved task in the list you choose.", "Sets name, description (with meeting quote and link), assignee, priority and due date.", "Status changes in ClickUp come back to Notemaker."],
    before: ["A ClickUp workspace and a list for meeting tasks, with statuses named “to do”, “in progress” and “complete” (or similar).", "A Notemaker admin, on the Pro or Team Pro plan.", "Team members whose Notemaker email matches their ClickUp email."],
    fields: [["Title", "Task name"], ["Description + quote + meeting link", "Description"], ["Priority high / medium / low", "Priority High / Normal / Low"], ["Owner", "Assignee"], ["Due date", "Due date"]],
    syncBack: ["Closed statuses, or names containing done or complete, mean done; progress, doing or review mean in progress.", "Notemaker registers a ClickUp webhook when you save the default list, so status changes arrive straight away.", REMIND_STOP, POLL],
    limits: ["Only your first ClickUp workspace is used.", "Reassigning in Notemaker adds the new person in ClickUp but doesn't remove the previous assignee.", "Notemaker sets statuses named “to do”, “in progress” and “complete”; if your list uses other names, status updates from Notemaker won't apply."],
    faqs: [{ q: "Which ClickUp priority does a high-priority task get?", a: "High maps to ClickUp's High, medium to Normal and low to Low. Notemaker never sets Urgent." }],
  },
  sheets: {
    what: ["Adds one row per approved task to a “Tasks” tab in the spreadsheet you choose.", "Columns: ID, Task, Owner (email), Due, Priority, Status and a link to the meeting.", "Changing the Status cell to Done updates the task in Notemaker."],
    before: ["A Google account and a spreadsheet you can edit (copy its ID from the URL).", "A Notemaker admin, on the Pro or Team Pro plan."],
    fields: [["(generated)", "ID"], ["Title", "Task"], ["Owner email", "Owner"], ["Due date", "Due"], ["Priority", "Priority"], ["Status", "Status: To do / In progress / Done"], ["Meeting link", "Meeting"]],
    syncBack: ["Notemaker reads the sheet every hour: a Status of done or complete means done, progress means in progress, anything else to do. Reopening a row is picked up too.", REMIND_STOP],
    limits: ["Status is read hourly; there is no instant update from Sheets.", "The task description and meeting quote aren't written to the sheet.", "If you reassign a task in Notemaker, the Owner cell isn't updated.", "Sheets is the simple option for teams without a task tool; use Jira, Asana, Trello, Notion or ClickUp for full sync."],
    faqs: [{ q: "Can I add my own columns to the Tasks sheet?", a: "You can add columns after the seven Notemaker uses (ID, Task, Owner, Due, Priority, Status, Meeting). Keep those seven in place, because Notemaker reads and rewrites them." }],
  },
  slack: {
    what: ["Posts each meeting's summary to a channel you choose, with the number of action items and a link to the meeting.", "Sends each owner a direct message for new tasks, reassignments and reminders.", "Owners finish, snooze or hand off a task with buttons, without opening Notemaker."],
    before: ["A Slack workspace where you can install apps.", "A Notemaker admin, on the Pro or Team Pro plan.", "Team members whose Notemaker email matches their Slack email.", "For task DMs: Settings → Notify via set to Slack."],
    messages: ["Meeting summary in your channel: the title, the summary, the number of action items and an “Open in Notemaker” link.", "Direct message to the owner: “New task assigned to you”, “Due soon”, “Due today” or “This task is overdue”, with the title, due date, priority and the meeting quote.", "Buttons: Done (completes it everywhere, including your task tool), Snooze 24h (pauses reminders), Reassign (pick a teammate, who gets notified), Need help (emails the meeting organizer)."],
    syncBack: ["Button clicks update the task in Notemaker straight away, and from there in your task tool."],
    limits: ["If a DM can't be delivered, the owner gets the same reminder by email (with Done, Snooze and Help links).", "Escalations for tasks that are two days overdue go to the organizer by email, not Slack.", "The summary is skipped if no channel is set."],
    faqs: [{ q: "Will everyone in the channel see each person's tasks?", a: "No. The channel gets the meeting summary only. Each person's tasks, reminders and buttons arrive as a private direct message." }],
  },
  teams: {
    what: ["Posts each meeting's summary to a Teams channel as a card.", "Posts task cards for new tasks and reminders, with Done, Snooze and Need-help links.", "No app install: it uses a channel's Incoming Webhook or a Workflows “post to channel” flow."],
    before: ["A Teams channel where you can add an Incoming Webhook or a Workflows flow.", "A Notemaker admin, on the Pro or Team Pro plan.", "For task cards: Settings → Notify via set to Microsoft Teams."],
    messages: ["Summary card: meeting title, summary, number of action items and an “Open in Notemaker” button.", "Task card in the channel, addressed to the owner: title, due date and priority.", "Links: Done, Snooze 24h and Need help open a short confirmation page (the links are signed and expire after 14 days). Reassign opens the task in Notemaker."],
    syncBack: ["Pressing Done or Snooze on the confirmation page updates the task in Notemaker and in your task tool."],
    limits: ["Task cards are posted in the channel, not as private messages, because Teams webhooks can only post to channels.", "If the webhook fails, the owner gets the reminder by email instead.", "There is no “send test message” button for Teams yet."],
    faqs: [{ q: "Do I need to install a Teams app?", a: "No. Add an Incoming Webhook (or a Workflows “post to a channel when a webhook request is received” flow) to your channel and paste its URL into Notemaker." }],
  },
  whatsapp: {
    what: ["Sends each owner their new tasks and reminders on WhatsApp.", "Owners reply 1 for Done, 2 to snooze 24 hours or 3 for help.", "Understands simple Hinglish replies such as “ho gaya” or “baad me”."],
    before: ["The Pro or Team Pro plan.", "A Twilio WhatsApp sender (or the Twilio sandbox) configured for your Notemaker server.", "Each person adds their WhatsApp number under Settings → My profile.", "Settings → Notify via set to WhatsApp."],
    messages: ["Task message: why they're getting it (new task, due soon, due today, overdue), the task title and due date, then “Reply: 1 = Done · 2 = Snooze 24h · 3 = Need help”.", "Replies: 1, done, ✅ or “ho gaya” completes the task; 2, snooze, later or “baad me” snoozes it; 3, help or “madad” emails the meeting organizer. Notemaker confirms each reply."],
    syncBack: ["A reply updates the most recent task sent to that number, in Notemaker and in your task tool."],
    limits: ["Meeting summaries aren't sent to WhatsApp; use Slack, Teams or email for those.", "Without an approved WhatsApp message template, WhatsApp only delivers messages within 24 hours of the person's last message.", "People without a number on their profile get reminders by email instead."],
    faqs: [{ q: "Can people reply in Hindi or Hinglish?", a: "Yes, for the common replies: “ho gaya” or “हो गया” marks the task done, “baad me” snoozes it and “madad” asks for help. The numbers 1, 2 and 3 always work." }],
  },
  "google-calendar": {
    what: ["Finds upcoming meetings on your primary Google Calendar that have a Google Meet, Zoom or Teams link.", "Lets you switch the meeting bot on for any of them, or have it join every meeting by default.", "Emails the organizer an agenda before recurring meetings, built from open tasks of earlier meetings in the series."],
    before: ["A Google account with your work calendar.", "A Notemaker admin. Calendars don't count toward your plan's integration limit."],
    syncBack: ["Notemaker re-reads the next 7 days of your calendar every 10 minutes, so new and moved meetings appear on their own.", "Changes to a meeting's title, time, link or guests are picked up on the next check."],
    limits: ["Only the primary calendar is read, and only timed events with a video link (all-day events are skipped).", "The bot joins only meetings where it's switched on. “Join all calendar meetings” is off by default, and can be limited to meetings organized by your team.", "Agenda emails go to the organizer only, about an hour before a recurring meeting, and only when there are open tasks.", "Read-only by default. Notemaker asks for permission to edit events only if you turn on adding the bot as a guest."],
    faqs: [{ q: "Will the bot join every meeting on my calendar?", a: "Only if you turn that on. By default nothing joins until you switch the bot on for a meeting. You can also make it join all meetings, or only meetings organized by your team." }],
  },
};

const plan = "Integrations are included on the Pro plan (up to 3) and Team Pro (unlimited). Calendars don't count toward the limit, and WhatsApp needs Pro or Team Pro.";

export const CONNECT_PAGES: ConnectPage[] = CONNECTIONS.filter((c) => DETAILS[c.id] && isEnabled(c.id)).map((c) => {
  const cat = CATALOG.find((x) => x.provider === c.id);
  const name = cat?.label ?? c.name;
  const d = DETAILS[c.id];
  const task = ["Project tool", "Project tool (fallback)"].includes(c.kind);
  const title = task ? `Send meeting action items to ${name} automatically` : c.kind.startsWith("Chat") ? `Meeting summaries and task reminders in ${name}` : `${name} integration for meeting notes`;
  return {
    slug: c.id, name, kind: c.kind, title, h1: title,
    description: task
      ? `${BRAND.name} turns meetings into action items with owners and due dates and creates them in ${name}, with status synced back. What syncs, setup and limits.`
      : c.kind.startsWith("Chat")
        ? `${BRAND.name} sends meeting summaries and task reminders to ${name}, so owners act on tasks where they already work. What's sent, setup and limits.`
        : `Connect ${name} so ${BRAND.name}'s bot can join your meetings and send agendas before recurring ones. What it reads, setup and limits.`,
    ...d,
    steps: c.steps,
    faqs: [
      { q: `How do I connect ${name} to ${BRAND.name}?`, a: c.steps.join(" ") },
      ...d.faqs,
      { q: `Is the ${name} integration free?`, a: plan },
    ],
  };
});

/** Shared rules that apply to every task-tool connection (shown on each task-tool page). */
export const TASK_RULES = TASK_COMMON;
export const isTaskTool = (p: ConnectPage) => p.kind.startsWith("Project tool");
export const connectBySlug = (s: string) => CONNECT_PAGES.find((p) => p.slug === s);
