import type { Seg } from "./transcript-export";

export type SpeakerStat = { speaker: string; talkSec: number; share: number; turns: number; questions: number; words: number };
export type Insights = {
  speakers: SpeakerStat[];
  totalSec: number;
  wordsPerMin: number;
  longestMonologue: { speaker: string; sec: number } | null;
  interruptions: number;
  trackers: { term: string; count: number; first: number | null }[];
};

const WPS = 2.5; // words per second, used when a provider gives no end time

/** Conversation analytics computed straight from the transcript: no extra AI calls. */
export function computeInsights(segs: Seg[], trackers: string[] = []): Insights {
  const by = new Map<string, SpeakerStat>();
  let longest: Insights["longestMonologue"] = null;
  let interruptions = 0;
  let run = { speaker: "", sec: 0 };
  let totalWords = 0;
  segs.forEach((s, i) => {
    const words = (s.text.match(/\S+/g) ?? []).length;
    const sec = s.end > s.start ? s.end - s.start : words / WPS;
    totalWords += words;
    const st = by.get(s.speaker) ?? { speaker: s.speaker, talkSec: 0, share: 0, turns: 0, questions: 0, words: 0 };
    st.talkSec += sec; st.words += words; st.turns += 1; st.questions += (s.text.match(/\?/g) ?? []).length;
    by.set(s.speaker, st);
    run = run.speaker === s.speaker ? { speaker: s.speaker, sec: run.sec + sec } : { speaker: s.speaker, sec };
    if (!longest || run.sec > longest.sec) longest = { ...run };
    const prev = segs[i - 1];
    if (prev && prev.speaker !== s.speaker && prev.end > 0 && s.start < prev.end - 0.2) interruptions++; // started before the previous speaker finished
  });
  const talk = [...by.values()].reduce((a, s) => a + s.talkSec, 0) || 1;
  const speakers = [...by.values()].map((s) => ({ ...s, share: Math.round((s.talkSec / talk) * 100) })).sort((a, b) => b.talkSec - a.talkSec);
  const lastEnd = segs.reduce((m, s) => Math.max(m, s.end, s.start), 0);
  const totalSec = Math.round(lastEnd || talk);
  const lower = segs.map((s) => ({ t: s.text.toLowerCase(), start: s.start }));
  return {
    speakers, totalSec, wordsPerMin: Math.round(totalWords / ((talk || 1) / 60)),
    longestMonologue: longest,
    interruptions,
    trackers: trackers.map((term) => {
      const k = term.toLowerCase();
      const hits = lower.filter((l) => l.t.includes(k));
      return { term, count: hits.length, first: hits[0]?.start ?? null };
    }),
  };
}
