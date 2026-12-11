export type CatalogItem = { provider: string; label: string; kind: "PM" | "COMMS" | "CALENDAR"; envKeys: string[]; fields?: string[]; blurb: string };

/** What the Integrations page shows. `fields` = field-mapping keys users may override. */
export const CATALOG: CatalogItem[] = [
  { provider: "notion", label: "Notion", kind: "PM", envKeys: ["NOTION_CLIENT_ID"], fields: ["title", "status", "owner", "due", "priority"], blurb: "Database rows with Status / Owner / Due" },
  { provider: "jira", label: "Jira", kind: "PM", envKeys: ["JIRA_CLIENT_ID"], fields: ["issueType"], blurb: "Issues with assignee, priority, due date" },
  { provider: "asana", label: "Asana", kind: "PM", envKeys: ["ASANA_CLIENT_ID"], blurb: "Tasks and projects" },
  { provider: "trello", label: "Trello", kind: "PM", envKeys: ["TRELLO_API_KEY"], blurb: "Cards, lists, members" },
  { provider: "clickup", label: "ClickUp", kind: "PM", envKeys: ["CLICKUP_CLIENT_ID"], blurb: "Tasks, lists, assignees" },
  { provider: "linear", label: "Linear", kind: "PM", envKeys: ["LINEAR_CLIENT_ID"], blurb: "Issues via GraphQL" },
  { provider: "monday", label: "Monday.com", kind: "PM", envKeys: ["MONDAY_CLIENT_ID"], blurb: "Board items via GraphQL" },
  { provider: "github", label: "GitHub Issues", kind: "PM", envKeys: ["GITHUB_CLIENT_ID"], blurb: "Issues with assignee + priority labels; closes sync both ways" },
  { provider: "todoist", label: "Todoist", kind: "PM", envKeys: ["TODOIST_CLIENT_ID"], blurb: "Tasks with priority, due date and assignee" },
  { provider: "sheets", label: "Google Sheets", kind: "PM", envKeys: ["GOOGLE_CLIENT_ID"], blurb: "Fallback: one row per task" },
  { provider: "slack", label: "Slack", kind: "COMMS", envKeys: ["SLACK_CLIENT_ID"], blurb: "Summary channel + DM buttons" },
  { provider: "teams", label: "Microsoft Teams", kind: "COMMS", envKeys: [], blurb: "Summary + adaptive-card reminders" },
  { provider: "discord", label: "Discord", kind: "COMMS", envKeys: [], blurb: "Summaries and reminders in a channel (webhook)" },
  { provider: "gchat", label: "Google Chat", kind: "COMMS", envKeys: [], blurb: "Card messages in a space (webhook)" },
  { provider: "telegram", label: "Telegram", kind: "COMMS", envKeys: [], blurb: "Bot messages to a group or channel" },
  { provider: "whatsapp", label: "WhatsApp", kind: "COMMS", envKeys: ["TWILIO_ACCOUNT_SID"], blurb: "Reminders with quick replies (Pro)" },
  { provider: "google-calendar", label: "Google Calendar", kind: "CALENDAR", envKeys: ["GOOGLE_CLIENT_ID"], blurb: "Meet links, FreeBusy availability & auto-join bot" },
  { provider: "google-workspace", label: "Gmail (send only)", kind: "COMMS", envKeys: ["GOOGLE_CLIENT_ID"], blurb: "Send meeting recaps and notifications from your address" },
  { provider: "google-drive", label: "Google Drive (pick files)", kind: "COMMS", envKeys: ["GOOGLE_CLIENT_ID"], blurb: "Choose Drive files and Docs to add to your knowledge base" },
];
