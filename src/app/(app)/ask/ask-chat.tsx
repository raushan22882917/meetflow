"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Source = { n: number; meetingId: string; title: string; startedAt: string; start: number; text: string };
type Turn = { role: "user" | "assistant"; content: string; sources?: Source[]; confidence?: "high" | "medium" | "low"; meetingsSearched?: number; usedAi?: boolean };

const SUGGEST = ["What did we decide this week?", "What are the open risks?", "What did I promise to do?", "Who owns the pricing page?"];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function AskChat({ meetingId, meetingTitle, initialQuestion, compact }: { meetingId?: string; meetingTitle?: string; initialQuestion?: string; compact?: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { if (initialQuestion) ask(initialQuestion); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    const history = turns.map((t) => ({ role: t.role, content: t.content }));
    setTurns((t) => [...t, { role: "user", content: question }]);
    setQ(""); setBusy(true);
    const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, meetingId, history }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setTurns((t) => [...t, r.ok ? { role: "assistant", content: j.answer, sources: j.sources, confidence: j.confidence, meetingsSearched: j.meetingsSearched, usedAi: j.usedAi } : { role: "assistant", content: j.error ?? "Something went wrong. Try again." }]);
    setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <div className={compact ? "flex h-full min-h-0 flex-col" : "mx-auto max-w-3xl space-y-4"}>
      <div className={compact ? "flex-1 space-y-3 overflow-y-auto p-4" : "contents"}>
      {!turns.length && (
        <Card className="space-y-4 p-6 text-center">
          <Sparkles className="mx-auto h-6 w-6" aria-hidden />
          <p className="text-sm text-muted-foreground">{meetingTitle ? "Ask a question about this meeting." : "Search your meeting memory in plain language. English, Hindi and Hinglish work."}</p>
          <div className="flex flex-wrap justify-center gap-2">{SUGGEST.map((s) => <button key={s} onClick={() => ask(s)} className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted">{s}</button>)}</div>
        </Card>
      )}
      {turns.map((t, i) => (
        <div key={i} className={t.role === "user" ? "flex justify-end" : ""}>
          <div className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm ${t.role === "user" ? "bg-primary text-primary-foreground" : "border border-border bg-card/60"}`}>
            <p className="whitespace-pre-line">{t.content}</p>
            {t.role === "assistant" && t.sources && (
              <div className="mt-3 space-y-1.5 border-t border-border pt-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <Badge tone={t.confidence === "high" ? "green" : t.confidence === "medium" ? "amber" : "gray"}>{t.confidence} confidence</Badge>
                  <span>{t.sources.length} source{t.sources.length === 1 ? "" : "s"}, searched {t.meetingsSearched} meeting{t.meetingsSearched === 1 ? "" : "s"}</span>
                </div>
                {t.sources.map((s) => (
                  <Link key={s.n} href={`/meetings/${s.meetingId}?t=${Math.floor(s.start)}#t${Math.floor(s.start)}`} className="block rounded-md border border-border bg-background/60 p-2 text-xs hover:bg-muted/40">
                    <span className="font-medium">[{s.n}] {s.title}</span> <span className="text-muted-foreground">· {s.startedAt.slice(0, 10)} · {clock(s.start)}</span>
                    <p className="mt-1 line-clamp-2 text-muted-foreground">{s.text}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
      {busy && <p className="text-sm text-muted-foreground" role="status">Reading your meetings…</p>}
      <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className={compact ? "m-3 flex gap-2 rounded-xl border border-border bg-background p-2" : "sticky bottom-4 flex gap-2 rounded-xl border border-border bg-card p-2 shadow-lg"}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={meetingTitle ? "Ask about this meeting…" : "Ask about your meetings…"} maxLength={500} className="h-10 flex-1 bg-transparent px-2 text-sm outline-none" aria-label="Your question" />
        <button disabled={busy || q.trim().length < 2} className="grid h-10 w-10 place-items-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40" aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}
