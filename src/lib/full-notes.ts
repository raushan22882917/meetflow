import { z } from "zod";
import { db } from "./db";
import { loadSegments } from "./meetings";
import { compactTranscript } from "./ai/extract";
import { chatComplete } from "./ai/chat";
import { HttpError } from "./rbac";

export const fullNotesSchema = z.object({
  sections: z.array(z.object({ heading: z.string().min(1).max(160), points: z.array(z.string().min(1).max(600)).min(1).max(12) })).min(1).max(14),
  next_steps: z.array(z.string().min(1).max(400)).max(12).default([]),
});
export type FullNotes = z.infer<typeof fullNotesSchema>;

/** Pull the first balanced JSON object out of a model reply (models sometimes wrap it in prose or a code fence). */
export function parseFullNotes(text: string): FullNotes {
  const start = text.indexOf("{");
  if (start < 0) throw new Error("no JSON in reply");
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return fullNotesSchema.parse(JSON.parse(text.slice(start, i + 1)));
  }
  throw new Error("unterminated JSON");
}

const SYSTEM = `You write detailed meeting notes from a transcript (English, Hindi or Hinglish; write the notes in English). Group the discussion by topic in the order it happened. For each topic give a short heading and 2-8 bullet points that capture what was said, who said it when it matters, numbers, decisions and reasons. Then list next steps. Use only what is in the transcript; never invent facts. Reply with JSON only, in this shape: {"sections":[{"heading":"...","points":["..."]}],"next_steps":["..."]}`;

/** Detailed notes by topic. Generated on demand (not for every meeting) to keep AI usage low, then stored. */
export async function generateFullNotes(meetingId: string, workspaceId: string): Promise<FullNotes> {
  const m = await db.meeting.findFirst({ where: { id: meetingId, workspaceId }, select: { id: true, title: true } });
  if (!m) throw new HttpError(404, "Not found");
  const segs = await loadSegments(m.id);
  if (!segs.length) throw new HttpError(409, "This meeting has no transcript yet");
  let last: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await chatComplete([
      { role: "system", content: SYSTEM },
      { role: "user", content: `Meeting: ${m.title}\n\n${compactTranscript(segs)}${attempt ? `\n\nYour previous reply was not valid (${last?.message.slice(0, 120)}). Reply with the JSON object only.` : ""}` },
    ], 3000);
    if (!reply) throw new HttpError(501, "No AI model is configured");
    try {
      const notes = parseFullNotes(reply.text);
      const prev = await db.meeting.findUnique({ where: { id: m.id }, select: { fullNotes: true } });
      if (prev?.fullNotes) await db.noteVersion.create({ data: { meetingId: m.id, field: "fullNotes", content: JSON.stringify(prev.fullNotes) } }); // rewriting replaces the page; the old one stays in History
      await db.meeting.update({ where: { id: m.id }, data: { fullNotes: { ...notes, generatedAt: new Date().toISOString() } } });
      return notes;
    } catch (e) { last = e as Error; }
  }
  throw new HttpError(502, "The AI did not return usable notes. Try again.");
}
