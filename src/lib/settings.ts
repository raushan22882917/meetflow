import { z } from "zod";

export const workspaceSettingsSchema = z.object({
  reminders: z
    .object({
      beforeDueHours: z.number().int().min(1).max(168).default(24),
      onDueDate: z.boolean().default(true),
      overdueNudge: z.boolean().default(true),
      escalateAfterHours: z.number().int().min(1).max(720).default(48),
      dailyDigest: z.boolean().default(true),
      weeklyReport: z.boolean().default(true),
    })
    .prefault({}),
  workingHours: z
    .object({
      start: z.string().regex(/^\d{2}:\d{2}$/).default("09:00"),
      end: z.string().regex(/^\d{2}:\d{2}$/).default("18:00"),
      days: z.array(z.number().int().min(0).max(6)).default([1, 2, 3, 4, 5]),
    })
    .prefault({}),
  quietHours: z
    .object({ start: z.string().regex(/^\d{2}:\d{2}$/).default("21:00"), end: z.string().regex(/^\d{2}:\d{2}$/).default("08:00") })
    .prefault({}),
  languages: z.array(z.enum(["en", "hi", "hinglish"])).default(["en", "hi", "hinglish"]),
  botDefaultOn: z.boolean().default(false),
  botSelfInvite: z.boolean().default(false), // with the user's approval, add the bot account as a guest on their calendar events so nobody has to admit it
  botWaitMinutes: z.number().int().min(1).max(120).default(20), // how long the bot waits in an empty meeting for people to arrive
  botAnswerChat: z.boolean().default(false), // the bot answers questions people type in the meeting chat from the shared knowledge base
  botScope: z.enum(["all", "organizer"]).default("all"), // which calendar meetings get the bot by default
  trackers: z.array(z.string().trim().min(1).max(40)).max(20).default([]), // words or phrases to flag in every meeting (competitors, topics)
  botVocabulary: z.array(z.string().trim().min(1).max(40)).max(60).default([]), // names and terms the bot should recognise and spell correctly (people, products, places)
  autoApprove: z.boolean().default(false),
  autoApproveMinConfidence: z.number().min(0).max(1).default(0.85),
  retentionDays: z.number().int().min(7).nullable().default(null),
  defaultPmProvider: z.string().nullable().default(null),
  notifyChannel: z.enum(["EMAIL", "SLACK", "TEAMS", "WHATSAPP", "DISCORD", "GCHAT", "TELEGRAM"]).default("EMAIL"),
  consentMessage: z
    .string()
    .default("Mishka, the MeetFlow AI notetaker, is recording and transcribing this meeting to capture action items."),
});

export type WorkspaceSettings = z.infer<typeof workspaceSettingsSchema>;

export function parseSettings(raw: unknown): WorkspaceSettings {
  return workspaceSettingsSchema.parse(raw ?? {});
}
