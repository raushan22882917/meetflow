import { PLANS, launchUnlimited, launchEnd } from "@/lib/plans";

const hrs = (min: number) => `${min / 60} hour${min === 60 ? "" : "s"}`;
export const inr = (n: number) => (n === 0 ? "₹0" : `₹${n.toLocaleString("en-IN")}`);
export const usd = (n: number) => (n === 0 ? "$0" : `$${n.toLocaleString("en-US")}`);
export type Currency = "INR" | "USD";
export const money = (c: Currency, n: number) => (c === "INR" ? inr(n) : usd(n));
/** India gets rupees (Razorpay), everyone else dollars (PayPal), unless they choose. */
export const defaultCurrency = (tz?: string): Currency => (tz?.startsWith("Asia/Kolkata") || tz?.startsWith("Asia/Calcutta") ? "INR" : "USD");

/** Marketing copy for plans. Numbers come from lib/plans.ts so what we advertise is what the product enforces. */
export const PLAN_CARDS = [
  {
    key: "free", name: PLANS.FREE.name, inr: PLANS.FREE.inr, inrYear: PLANS.FREE.inrYear, usd: PLANS.FREE.usd, usdYear: PLANS.FREE.usdYear, blurb: launchUnlimited() ? `Free during launch until ${launchEnd().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}: unlimited teammates and integrations` : "Try MeetFlow on your own meetings", popular: false,
    features: [`${PLANS.FREE.seats} user`, `${hrs(PLANS.FREE.recordingMinutes)} of recording a month`, "Sarvam AI transcription for Hindi, Hinglish and English", "AI summary, action items and decisions", `${PLANS.FREE.aiQuestions} AI questions a month`, `Search your last ${PLANS.FREE.historyDays} days of meetings`, "Plain-text transcript export"],
  },
  {
    key: "pro", name: PLANS.PRO.name, inr: PLANS.PRO.inr, inrYear: PLANS.PRO.inrYear, usd: PLANS.PRO.usd, usdYear: PLANS.PRO.usdYear, blurb: "For freelancers and individual professionals", popular: true,
    features: [`${PLANS.PRO.seats} user`, `${hrs(PLANS.PRO.recordingMinutes)} of recording a month`, "Everything in Free", `${PLANS.PRO.aiQuestions} AI questions a month`, "Search your full meeting history", "Export TXT, Word, Markdown, SRT, VTT and JSON", `Connect up to ${PLANS.PRO.integrations} tools (Notion, Jira, Slack and more)`, "WhatsApp reminders", "Personal analytics"],
  },
  {
    key: "business", name: PLANS.BUSINESS.name, inr: PLANS.BUSINESS.inr, inrYear: PLANS.BUSINESS.inrYear, usd: PLANS.BUSINESS.usd, usdYear: PLANS.BUSINESS.usdYear, blurb: "For small teams that run on follow-through", popular: false,
    features: [`${PLANS.BUSINESS.seats} users`, `${hrs(PLANS.BUSINESS.recordingMinutes)} of recording a month, shared`, `${PLANS.BUSINESS.aiQuestions} AI questions a month, shared`, "Everything in Pro", "Unlimited integrations and no-code automations", "Team collaboration: comments, @mentions, shared library", "Team analytics: promises made vs kept, by person", "Audit log and data-retention policies"],
  },
];

const row = (label: string, f: (p: (typeof PLANS)[keyof typeof PLANS]) => string): [string, string, string, string] => [label, f(PLANS.FREE), f(PLANS.PRO), f(PLANS.BUSINESS)];

export const COMPARE: [string, string, string, string][] = [
  row("Users", (p) => String(p.seats)),
  row("Recording hours a month", (p) => String(p.recordingMinutes / 60)),
  row("AI questions a month", (p) => String(p.aiQuestions)),
  row("Integrations", (p) => (p.integrations === Infinity ? "Unlimited" : p.integrations === 0 ? "—" : String(p.integrations))),
  row("Meeting history search", (p) => (p.historyDays ? `Last ${p.historyDays} days` : "Full history")),
  row("Transcript export", (p) => (p.exports.length === 1 ? "Plain text" : "All formats")),
  row("WhatsApp reminders", (p) => (p.whatsapp ? "✓" : "—")),
  row("Analytics", (p) => (p.analytics === "none" ? "—" : p.analytics === "personal" ? "Personal" : "Team")),
  row("No-code automations", (p) => (p.automations ? "✓" : "—")),
  row("Audit log and retention policies", (p) => (p.name === "Team Pro" ? "✓" : "—")),
  ["Meeting bot (Meet, Zoom, Teams)", "✓", "✓", "✓"],
  ["REST API, webhooks, MCP server", "✓", "✓", "✓"],
];
