import type { Segment } from "./api.js";

/** One question to the bot and its answer, kept so the meeting page can list it. */
export type Exchange = { question: string; answer: string; asker: string | null; via: "chat" | "voice" };

/**
 * Everything said to or by the bot during the call, on one clock (seconds since the recording started):
 * chat questions and the bot's chat answers, and what the bot said aloud. It is merged into the meeting transcript at the end,
 * so the record shows the whole conversation with the bot, not just what the recording picked up.
 */
export class Convo {
  readonly t0 = Date.now();
  readonly lines: Segment[] = [];
  private now() { return (Date.now() - this.t0) / 1000; }
  line(speaker: string, text: string) {
    const t = text.replace(/\s+/g, " ").trim();
    if (t) this.lines.push({ speaker, text: t, start: this.now(), end: this.now() });
  }
}

/** Put segments from another clock (started at `fromT0`, ms) on the main clock (started at `toT0`). */
export function shift(segs: Segment[], fromT0: number, toT0: number): Segment[] {
  const d = (fromT0 - toT0) / 1000;
  return segs.map((s) => ({ ...s, start: Math.max(0, s.start + d), end: Math.max(0, s.end + d) }));
}

/**
 * The final meeting transcript: what people said (from the recording, or from live listening when there is no transcriber)
 * plus the bot's side (spoken answers and chat), in time order. Live "Speaker" guesses are dropped when a real transcript exists.
 */
export function buildTranscript(o: { recorded: Segment[]; liveSpeech: Segment[]; botSpoken: Segment[]; chat: Segment[] }): Segment[] {
  const people = o.recorded.length ? o.recorded : o.liveSpeech;
  return [...people, ...o.botSpoken, ...o.chat].sort((a, b) => a.start - b.start || a.end - b.end);
}
