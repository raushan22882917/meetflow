export type Seg = { speaker: string; text: string; start: number; end: number };

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, "0");
export const clock = (s: number) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
function stamp(s: number, comma: boolean) {
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${pad(s / 3600)}:${pad((s % 3600) / 60)}:${pad(s % 60)}${comma ? "," : "."}${pad(ms, 3)}`;
}

/** Cue end: the segment's own end, else the next start (never longer than 8 s, so a long silence doesn't leave a caption up), else +3 s. */
function cueEnd(segs: Seg[], i: number) {
  const s = segs[i];
  if (s.end > s.start) return s.end;
  const next = segs[i + 1]?.start;
  return next && next > s.start ? Math.min(next, s.start + 8) : s.start + 3;
}

export const toTxt = (title: string, segs: Seg[]) => `${title}\n\n${segs.map((s) => `[${clock(s.start)}] ${s.speaker}: ${s.text}`).join("\n")}\n`;

export const toMd = (title: string, date: string, segs: Seg[]) =>
  `# ${title}\n\n_${date}_\n\n${segs.map((s) => `**${s.speaker}** (${clock(s.start)})  \n${s.text}`).join("\n\n")}\n`;

export const toSrt = (segs: Seg[]) => segs.map((s, i) => `${i + 1}\n${stamp(s.start, true)} --> ${stamp(cueEnd(segs, i), true)}\n${s.speaker}: ${s.text}\n`).join("\n");

export const toVtt = (segs: Seg[]) => `WEBVTT\n\n${segs.map((s, i) => `${stamp(s.start, false)} --> ${stamp(cueEnd(segs, i), false)}\n<v ${s.speaker}>${s.text}`).join("\n\n")}\n`;

export const FORMATS = { txt: "text/plain; charset=utf-8", md: "text/markdown; charset=utf-8", srt: "application/x-subrip; charset=utf-8", vtt: "text/vtt; charset=utf-8", json: "application/json", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" } as const;
export type Format = keyof typeof FORMATS;
