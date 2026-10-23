import { clock } from "@/lib/transcript-export";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import type { Insights } from "@/lib/insights";

export function InsightsCard({ i, meetingId }: { i: Insights; meetingId: string }) {
  if (!i.speakers.length) return null;
  const COLORS = ["bg-purple-400", "bg-emerald-400", "bg-sky-400", "bg-red-400", "bg-amber-400"];
  return (
    <Card>
      <CardHeader><CardTitle>Conversation insights</CardTitle></CardHeader>
      <CardBody className="space-y-4 text-sm">
        <div>
          <div className="eyebrow mb-1.5">Talk time</div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={i.speakers.map((s) => `${s.speaker} ${s.share}%`).join(", ")}>{i.speakers.map((s, k) => <div key={s.speaker} className={COLORS[k % COLORS.length]} style={{ width: `${s.share}%` }} />)}</div>
          <ul className="mt-2 space-y-1">{i.speakers.map((s, k) => (
            <li key={s.speaker} className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${COLORS[k % COLORS.length]}`} />{s.speaker}</span><span className="text-muted-foreground">{s.share}% · {s.turns} turns · {s.questions} questions</span></li>
          ))}</ul>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center text-xs">
          {[[`${Math.round(i.totalSec / 60)} min`, "Length"], [`${i.wordsPerMin}`, "Words / min"], [`${i.interruptions}`, "Interruptions"]].map(([v, l]) => <div key={l} className="rounded-md border border-border p-2"><dd className="text-base font-semibold">{v}</dd><dt className="text-muted-foreground">{l}</dt></div>)}
        </dl>
        {i.longestMonologue && i.longestMonologue.sec >= 30 && <p className="text-xs text-muted-foreground">Longest stretch without a break: {i.longestMonologue.speaker}, {clock(i.longestMonologue.sec)}.</p>}
        {i.trackers.some((t) => t.count > 0) && (
          <div>
            <div className="eyebrow mb-1.5">Tracked terms</div>
            <div className="flex flex-wrap gap-1.5">{i.trackers.filter((t) => t.count > 0).map((t) => <a key={t.term} href={t.first !== null ? `/meetings/${meetingId}?t=${Math.floor(t.first)}#t${Math.floor(t.first)}` : undefined} className="rounded-full border border-border px-2 py-0.5 text-xs hover:bg-muted">{t.term} <span className="text-muted-foreground">×{t.count}</span></a>)}</div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
