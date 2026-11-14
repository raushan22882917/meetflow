/**
 * Single source of truth for the product's name and positioning. Change `name` here to rebrand the marketing site,
 * metadata, structured data, llms.txt and emails. (Technical identifiers such as the `af_` API-key prefix are
 * intentionally unchanged so existing keys keep working.)
 */
import { pmNames } from "./integrations/enabled";

export const BRAND = {
  name: "Notemaker",
  tagline: "AI meeting notes that make sure the work gets done",
  /** One-sentence definition, written to be quoted verbatim by search and AI answer engines. */
  definition:
    `Notemaker is an AI meeting follow-up tool: it turns meeting transcripts and recordings into action items with owners and deadlines, syncs them to ${pmNames().slice(0, 4).join(", ")} and other tools, and reminds people until the work is done, in English, Hindi and Hinglish.`,
  description:
    `Notemaker turns meetings into tracked tasks. AI extracts action items, owners and deadlines from Google Meet, Zoom and Teams meetings (English, Hindi, Hinglish), syncs them to ${pmNames().slice(0, 3).join(", ")} and more, and follows up until they're done.`,
  /** Search-result snippet: kept under 160 characters so it isn't cut off. */
  metaDescription: "AI meeting notes that turn Meet, Zoom and Teams calls into tasks with owners and due dates, synced to Jira, Asana or Notion, with reminders. Works in Hinglish.",
  botName: "Notemaker Bot (recording)",
  keywords: ["AI meeting notes", "meeting action items", "meeting follow-up", "Hinglish meeting transcription", "meeting to Jira", "AI notetaker", "task tracking from meetings", "decision log"],
} as const;

export const siteUrl = () => (process.env.APP_URL ?? "https://notemaker.autobot360.com").replace(/\/$/, "");
export const PRODUCTION_URL = "https://notemaker.autobot360.com";
/** URL to show in public docs and copy-paste snippets: the deployed site, never a localhost dev address. */
export const publicSiteUrl = () => {
  const u = siteUrl();
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(u) ? PRODUCTION_URL : u;
};
export const abs = (path = "") => `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
