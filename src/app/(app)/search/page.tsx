import Link from "next/link";
import { Search } from "lucide-react";
import { requireCtx } from "@/lib/session";
import { searchTranscripts, parseQuery } from "@/lib/search";
import { viewerTz, fmtDateTime } from "@/lib/tz";
import { clock } from "@/lib/transcript-export";
import { PLANS } from "@/lib/plans";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Search as HeaderIcon } from "lucide-react";

function highlight(text: string, terms: string[]) {
  if (!terms.length) return text;
  const rx = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(rx).map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-amber-400/25 px-0.5 text-foreground">{part}</mark> : part));
}

export default async function SearchPage(props: { searchParams: Promise<{ q?: string }> }) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  const tz = await viewerTz(ctx.user.timezone);
  const q = (searchParams.q ?? "").trim().slice(0, 200);
  const hits = q ? await searchTranscripts(ctx.workspace.id, q, 40, PLANS[ctx.workspace.plan].historyDays) : [];
  const { terms } = parseQuery(q);
  const byMeeting = new Map<string, typeof hits>();
  for (const h of hits) byMeeting.set(h.meetingId, [...(byMeeting.get(h.meetingId) ?? []), h]);
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Knowledge" title="Search" sub="Find what was said across every meeting." />
      <form className="mb-5 flex gap-2">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><input name="q" defaultValue={q} autoFocus placeholder='Try: pricing, "launch date", or speaker:Priya' className="h-10 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm" /></div>
        <button className="h-10 rounded-md bg-primary px-4 text-sm text-primary-foreground">Search</button>
      </form>
      {PLANS[ctx.workspace.plan].historyDays && <p className="mb-3 text-xs text-muted-foreground">Your plan searches the last {PLANS[ctx.workspace.plan].historyDays} days. <Link href="/billing" className="underline underline-offset-4">Upgrade</Link> for your full history.</p>}
      {q && !hits.length && <p className="text-sm text-muted-foreground">No lines match. Try fewer words, or wrap an exact phrase in quotes.</p>}
      <div className="space-y-4">
        {[...byMeeting.entries()].map(([id, hs]) => (
          <Card key={id}>
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-sm">
              <Link href={`/meetings/${id}`} className="font-medium hover:underline">{hs[0].title}</Link>
              <span className="text-xs text-muted-foreground">{fmtDateTime(hs[0].startedAt, tz)}</span>
            </div>
            <div className="divide-y divide-border">
              {hs.map((h, i) => (
                <Link key={i} href={`/meetings/${id}?t=${Math.floor(h.start)}#t${Math.floor(h.start)}`} className="block px-4 py-2.5 text-sm hover:bg-muted/30">
                  <span className="font-medium">{h.speaker}</span> <span className="text-xs text-muted-foreground">{clock(h.start)}</span>
                  <p className="mt-0.5 text-muted-foreground">{highlight(h.text, terms)}</p>
                </Link>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
