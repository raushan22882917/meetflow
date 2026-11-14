import { z } from "zod";
import { db } from "./db";
import { loadSegments } from "./meetings";
import { compactTranscript } from "./ai/extract";
import { chatComplete } from "./ai/chat";
import { HttpError } from "./rbac";

export type Chapter = { title: string; start: number };
type Seg = { start: number };

/**
 * Make AI chapters safe to show: valid entries only, sorted, snapped to the start of a real transcript line,
 * duplicates merged, and the first chapter starting at the first line so nothing sits before it.
 */
export function normalizeChapters(raw: unknown, segs: Seg[]): Chapter[] {
  const list = z.array(z.object({ title: z.string(), start: z.number() })).catch([]).parse(raw);
  if (!segs.length || !list.length) return [];
  const starts = segs.map((s) => s.start);
  const snap = (t: number) => starts.reduce((best, s) => (Math.abs(s - t) < Math.abs(best - t) ? s : best), starts[0]);
  const out: Chapter[] = [];
  for (const c of [...list].sort((a, b) => a.start - b.start)) {
    const title = c.title.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!title) continue;
    const start = snap(Math.max(0, c.start));
    if (out.some((o) => o.start === start)) continue;
    out.push({ title, start });
  }
  if (out.length) out[0].start = starts[0];
  return out;
}

const SYSTEM = `Split a meeting transcript (English, Hindi or Hinglish) into topic chapters, in order. Each chapter: a short English title (2-6 words) and "start" = the start in seconds of the chapter's first line (lines look like "m:ss Speaker: text"; 1:30 = 90). Use 1-2 chapters for a short meeting and up to 8 for a long one; cover the whole meeting. Reply with JSON only: {"chapters":[{"title":"...","start":0}]}`;

/** Chapters for a meeting processed before chapters existed. One small AI call, then stored on the meeting. */
export async function generateChapters(meetingId: string, workspaceId: string): Promise<Chapter[]> {
  const m = await db.meeting.findFirst({ where: { id: meetingId, workspaceId }, select: { id: true, title: true } });
  if (!m) throw new HttpError(404, "Not found");
  const segs = await loadSegments(m.id);
  if (!segs.length) throw new HttpError(409, "This meeting has no transcript yet");
  const reply = await chatComplete([
    { role: "system", content: SYSTEM },
    { role: "user", content: `Meeting: ${m.title}\n\n${compactTranscript(segs)}` },
  ], 800);
  if (!reply) throw new HttpError(501, "No AI model is configured");
  const json = reply.text.slice(reply.text.indexOf("{"), reply.text.lastIndexOf("}") + 1);
  let parsed: unknown;
  try { parsed = JSON.parse(json).chapters; } catch { throw new HttpError(502, "The AI did not return usable chapters. Try again."); }
  const chapters = normalizeChapters(parsed, segs);
  if (!chapters.length) throw new HttpError(502, "The AI did not return usable chapters. Try again.");
  await db.meeting.update({ where: { id: m.id }, data: { chapters: chapters as never } });
  return chapters;
}
