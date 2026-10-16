import type { Segment } from "./ai/extract";

/**
 * Parse pasted transcripts. Supported line shapes:
 *   "Priya: I'll send the deck"        "[02:15] Priya: …"      "00:02:15 Priya: …"      "Priya (02:15): …"
 * Lines without a speaker are appended to the previous segment (or labelled "Speaker 1").
 */
export function parseTranscript(text: string): Segment[] {
  const segs: Segment[] = [];
  const rx = /^\s*(?:\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*)?([^\n:()\[\]]{1,40}?)\s*(?:\((\d{1,2}:\d{2}(?::\d{2})?)\))?\s*:\s*(.+)$/;
  let t = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = line.match(rx);
    if (m && !/^https?$/i.test(m[2].trim())) {
      const ts = m[1] ?? m[3];
      if (ts) t = toSeconds(ts);
      segs.push({ speaker: m[2].trim(), text: m[4].trim(), start: ts ? toSeconds(ts) : t, end: 0 });
      t += 5;
    } else if (segs.length) {
      segs[segs.length - 1].text += " " + line.trim();
    } else {
      segs.push({ speaker: "Speaker 1", text: line.trim(), start: 0, end: 0 });
    }
  }
  segs.forEach((s, i) => (s.end = segs[i + 1]?.start ?? s.start + 5));
  return segs;
}

function toSeconds(ts: string) {
  const p = ts.split(":").map(Number);
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
}
