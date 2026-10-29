/** Discord sends each speaker's audio separately, so every person gets their own track and the speaker names are exact (no guessing). */
export const BPS = 48000 * 2 * 2; // decoded audio: 48 kHz, stereo, 16-bit
export const GAP_SEC = 0.3; // silence put between one person's utterances so the speech recogniser keeps them apart

export type Piece = { concatStart: number; realStart: number; dur: number };

export class TrackMap {
  pieces: Piece[] = [];
  private bytes = 0;
  /** Start a new utterance that began `realStartSec` seconds into the call. Returns how many bytes of silence to write first. */
  begin(realStartSec: number): number {
    const gap = this.pieces.length ? Math.round(GAP_SEC * BPS / 4) * 4 : 0;
    this.bytes += gap;
    this.pieces.push({ concatStart: this.bytes / BPS, realStart: realStartSec, dur: 0 });
    return gap;
  }
  add(bytes: number) {
    this.bytes += bytes;
    const p = this.pieces[this.pieces.length - 1];
    if (p) p.dur = this.bytes / BPS - p.concatStart;
  }
  get speechSeconds() { return this.pieces.reduce((a, p) => a + p.dur, 0); }
  get totalBytes() { return this.bytes; }
  /** A time in the stitched-together audio back to a time in the real call. */
  toReal(t: number): number {
    for (let i = this.pieces.length - 1; i >= 0; i--) if (t >= this.pieces[i].concatStart - 0.05) return this.pieces[i].realStart + Math.max(0, t - this.pieces[i].concatStart);
    return this.pieces[0]?.realStart ?? t;
  }
}

export type Seg = { speaker: string; text: string; start: number; end: number };
/** Put one person's recognised segments back on the call's timeline and clean them for the app. */
export function remapSegments(map: TrackMap, speaker: string, segs: { text: string; start: number; end: number }[]): Seg[] {
  return segs.filter((s) => s.text?.trim()).map((s) => {
    const start = map.toReal(s.start);
    return { speaker: speaker.slice(0, 80) || "Speaker", text: s.text.trim().slice(0, 20000), start, end: Math.max(start, start + Math.max(0, s.end - s.start)) };
  });
}

export const mergeSegments = (all: Seg[]) => [...all].sort((a, b) => a.start - b.start);

/** Longest the bot waits alone in a voice channel before leaving. */
export const humansLeft = (humans: number, aloneSince: number, now: number, graceMs: number) => humans === 0 && aloneSince > 0 && now - aloneSince >= graceMs;
