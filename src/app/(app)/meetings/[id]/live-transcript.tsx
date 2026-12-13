"use client";
import { useEffect, useRef, useState } from "react";

type Line = { seq: number; speaker: string; text: string; at: number };
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** What the bot is hearing right now, line by line, while the meeting is still going. The saved transcript replaces it when the call ends. */
export function LiveTranscript({ meetingId }: { meetingId: string }) {
  const [lines, setLines] = useState<Line[]>([]);
  const last = useRef(-1);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    let off = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/meetings/${meetingId}/live?after=${last.current}`, { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { lines: Line[] };
        if (off || !j.lines.length) return;
        last.current = j.lines[j.lines.length - 1].seq;
        setLines((p) => [...new Map([...p, ...j.lines].map((l) => [l.seq, l])).values()].sort((a, b) => a.at - b.at || a.seq - b.seq)); // an answer can arrive a moment before the question line that caused it
      } catch { /* try again on the next tick */ }
    };
    void tick();
    const t = setInterval(tick, 1200);
    return () => { off = true; clearInterval(t); };
  }, [meetingId]);

  useEffect(() => { const el = box.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [lines]);

  return (
    <section className="mb-6 rounded-lg border bg-card">
      <header className="flex items-center gap-2 border-b px-4 py-2.5">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" /></span>
        <h2 className="text-sm font-semibold">Live transcript</h2>
        <span className="ml-auto text-xs text-muted-foreground">{lines.length ? `${lines.length} lines` : "listening"}</span>
      </header>
      <div ref={box} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }} className="max-h-80 space-y-2 overflow-y-auto px-4 py-3 text-sm">
        {lines.length === 0 && <p className="text-muted-foreground">Lines appear here a few seconds after people speak.</p>}
        {lines.map((l) => (
          <div key={l.seq} className="flex gap-3">
            <span className="w-11 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground">{mmss(l.at)}</span>
            <p className={l.speaker === "Mishka" ? "text-primary" : ""}><span className="font-medium">{l.speaker}</span><span className="text-muted-foreground">: </span>{l.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
