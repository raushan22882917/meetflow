import { db } from "./db";
import { geminiChat, recordGeminiUsage } from "./ai/gemini";
import { HttpError } from "./rbac";

export const AUDIENCES = { team: "the project team", executives: "senior executives who want outcomes and risks in under a minute", client: "an external client (professional, no internal gossip or blame)", customer: "a non-technical customer or shop owner (plain words)" } as const;
export const LANGUAGES = { english: "English", hindi: "Hindi (Devanagari script)", hinglish: "Hinglish (Hindi in Latin script mixed with English, natural and spoken)", tamil: "Tamil", tanglish: "Tanglish (Tamil in Latin script mixed with English)", bengali: "Bengali", marathi: "Marathi", telugu: "Telugu" } as const;
export const CHANNELS = {
  email: { name: "an email with a subject line and short paragraphs", max: 1500 },
  slack: { name: "a Slack message: short, scannable bullets, light formatting", max: 1200 },
  whatsapp: { name: "a WhatsApp message: very short, friendly, a few emojis at most, under 700 characters", max: 700 },
  sms: { name: "an SMS under 300 characters", max: 300 },
  voice: { name: "a script to be read aloud by a voice assistant: no bullets or symbols, short sentences", max: 900 },
  tweet: { name: "a single post under 280 characters", max: 280 },
} as const;
export type Audience = keyof typeof AUDIENCES;
export type Language = keyof typeof LANGUAGES;
export type Channel = keyof typeof CHANNELS;

export const isAudience = (v: unknown): v is Audience => typeof v === "string" && v in AUDIENCES;
export const isLanguage = (v: unknown): v is Language => typeof v === "string" && v in LANGUAGES;
export const isChannel = (v: unknown): v is Channel => typeof v === "string" && v in CHANNELS;

/** The prompt, kept separate so it can be tested without calling a model. */
export function repurposePrompt(o: { audience: Audience; language: Language; channel: Channel }) {
  return `You rewrite meeting notes for a different reader. Write ${CHANNELS[o.channel].name}, for ${AUDIENCES[o.audience]}, in ${LANGUAGES[o.language]}.
Use ONLY facts in the notes. Never invent names, numbers, dates or commitments. Keep names, product names and numbers exactly as given. If something is unclear leave it out.
Always include decisions and action items with owners and deadlines when they exist. Never write a word in two scripts at once: keep names and product names in Latin letters, and write everything else fully in the target language. Formatting: WhatsApp uses *single asterisks* for bold, never **double**; Slack uses *bold*; SMS, voice and post have no formatting at all. Output only the message itself, no preface. Stay within ${CHANNELS[o.channel].max} characters.`;
}

/** Turn a processed meeting into content for one audience, language and channel. */
export async function repurposeMeeting(workspaceId: string, meetingId: string, o: { audience: Audience; language: Language; channel: Channel }) {
  const m = await db.meeting.findFirst({ where: { id: meetingId, workspaceId }, include: { decisions: true, tasks: { where: { status: { notIn: ["REJECTED", "PENDING_REVIEW"] } }, include: { owner: true } } } });
  if (!m) throw new HttpError(404, "Meeting not found");
  if (!m.summary && !m.executiveSummary) throw new HttpError(409, "This meeting has no notes yet. Try again when processing finishes.");
  const notes = [
    `Meeting: ${m.title} (${m.startedAt.toISOString().slice(0, 10)})`,
    m.executiveSummary ? `Executive summary: ${m.executiveSummary}` : "",
    m.summary ? `Summary:\n${m.summary}` : "",
    (m.keyPoints as string[]).length ? `Key points:\n- ${(m.keyPoints as string[]).join("\n- ")}` : "",
    m.decisions.length ? `Decisions:\n- ${m.decisions.map((d) => d.text).join("\n- ")}` : "",
    m.tasks.length ? `Action items:\n- ${m.tasks.map((t) => `${t.title} (${t.owner?.name ?? t.ownerName ?? "unassigned"}${t.due ? `, due ${t.due.toISOString().slice(0, 10)}` : ""})`).join("\n- ")}` : "",
    (m.risks as string[]).length ? `Risks:\n- ${(m.risks as string[]).join("\n- ")}` : "",
  ].filter(Boolean).join("\n\n");
  const r = await geminiChat([{ role: "system", content: repurposePrompt(o) }, { role: "user", content: notes }], { maxTokens: 900, temperature: 0.3 });
  await recordGeminiUsage({ workspaceId, meetingId: m.id, kind: "chat", model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens });
  return { text: r.text.trim().slice(0, CHANNELS[o.channel].max + 200), ...o, meetingTitle: m.title };
}
