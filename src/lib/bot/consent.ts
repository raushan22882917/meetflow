import { chatList, pmList } from "../integrations/enabled";
import { abs } from "../brand";

/** Messages the settings default used to hold; a workspace still on one of these gets the richer built-in announcement. */
const LEGACY = new Set(["", "Mishka, the MeetFlow AI notetaker, is recording and transcribing this meeting to capture action items.", "MeetFlow Bot is recording and transcribing this meeting to capture action items.", "ActionFlow Bot is recording and transcribing this meeting to capture action items."]);

/**
 * What the bot posts in the meeting chat when it joins. Everyone in the call sees it, so it says plainly that the meeting is
 * being recorded, what happens next, and which tools the follow-up reaches. A custom message from Settings is respected and
 * only gets a short link line added.
 */
export function consentText(custom?: string | null): string {
  const c = (custom ?? "").trim();
  if (c && !LEGACY.has(c)) return `${c}\nPowered by MeetFlow: ${abs()}`;
  return [
    "Hi, I am Mishka, the MeetFlow AI notetaker. I am recording and transcribing this meeting. English, Hindi and Hinglish are supported.",
    "After the call it sends a summary, the decisions, and action items with owners and deadlines, so nobody has to take notes.",
    `Tasks go to ${pmList()} and reminders to ${chatList()}, and you approve them before anything is sent.`,
    `If you don't want to be recorded, tell the host and I will leave. Details: ${abs()}`,
  ].join("\n");
}
