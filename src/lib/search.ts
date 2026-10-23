import { db } from "./db";
import { loadSegments } from "./meetings";

export type Hit = { meetingId: string; title: string; startedAt: Date; speaker: string; start: number; text: string };

/** Quoted text is an exact phrase; otherwise every word must appear in the line. `speaker:name` narrows by speaker. */
export function parseQuery(q: string) {
  let speaker: string | undefined;
  const rest = q.replace(/speaker:("([^"]+)"|\S+)/i, (_m, a, b) => { speaker = (b ?? a).toLowerCase(); return ""; }).trim();
  const phrase = rest.match(/^"(.+)"$/)?.[1];
  const terms = phrase ? [phrase.toLowerCase()] : rest.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  return { terms, speaker };
}

export const lineMatches = (text: string, speaker: string, p: ReturnType<typeof parseQuery>) => {
  const t = text.toLowerCase();
  return (!p.speaker || speaker.toLowerCase().includes(p.speaker)) && (!p.terms.length ? !!p.speaker : p.terms.every((w) => t.includes(w)));
};

/** Transcripts are stored encrypted, so matching happens after decryption over the most recent meetings. */
export async function searchTranscripts(workspaceId: string, q: string, limit = 40, sinceDays: number | null = null): Promise<Hit[]> {
  const p = parseQuery(q);
  if (!p.terms.length && !p.speaker) return [];
  const meetings = await db.meeting.findMany({ where: { workspaceId, transcript: { isNot: null }, ...(sinceDays ? { startedAt: { gte: new Date(Date.now() - sinceDays * 86400_000) } } : {}) }, select: { id: true, title: true, startedAt: true }, orderBy: { startedAt: "desc" }, take: 150 });
  const hits: Hit[] = [];
  for (let i = 0; i < meetings.length && hits.length < limit; i += 10) {
    const batch = await Promise.all(meetings.slice(i, i + 10).map(async (m) => ({ m, segs: await loadSegments(m.id) })));
    for (const { m, segs } of batch)
      for (const s of segs) if (lineMatches(s.text, s.speaker, p) && hits.length < limit) hits.push({ meetingId: m.id, title: m.title, startedAt: m.startedAt, speaker: s.speaker, start: s.start, text: s.text });
  }
  return hits;
}
