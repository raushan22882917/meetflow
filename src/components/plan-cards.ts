/** Marketing copy for plans. Every line here is enforced (or delivered) by the product; see lib/plans.ts for the limits. */
export const PLAN_CARDS = [
  { key: "free", name: "Free", usd: 0, inr: 0, blurb: "For trying it with one team", features: ["5 meetings per month", "1 integration of your choice", "AI action items from pasted transcripts, uploads or the meeting bot", "Review queue with the source quote for every task", "Decision log, daily digest and calendar feed", "REST API, webhooks and MCP access"] },
  { key: "pro", name: "Pro", usd: 12, inr: 799, blurb: "For teams that run on follow-through", popular: true, features: ["Unlimited meetings", "All task tools and chat channels", "WhatsApp reminders (via Twilio)", "Two-way sync with Jira, Notion, GitHub, Linear and more", "Auto-approve and agendas for recurring meetings", "Everything in Free"] },
  { key: "business", name: "Business", usd: 25, inr: 1999, blurb: "For orgs that need control", features: ["Everything in Pro", "Analytics: promises made vs kept, by person", "Audit log of every change", "Data-retention policies", "Google and Microsoft sign-in (SAML on request)", "Email support"] },
];

export const COMPARE: [string, string, string, string][] = [
  ["Meetings per month", "5", "Unlimited", "Unlimited"],
  ["Integrations", "1", "All", "All"],
  ["Meeting bot (Google Meet, Zoom, Teams)", "✓", "✓", "✓"],
  ["Paste or upload transcripts and audio", "✓", "✓", "✓"],
  ["Review queue, decision log, digests", "✓", "✓", "✓"],
  ["REST API, webhooks, MCP server", "✓", "✓", "✓"],
  ["WhatsApp reminders", "—", "✓", "✓"],
  ["Analytics dashboard", "—", "—", "✓"],
  ["Audit log", "—", "—", "✓"],
  ["Data-retention policies", "—", "—", "✓"],
];
