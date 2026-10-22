import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { loadSegments } from "@/lib/meetings";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, priorityTone, statusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtTimestamp } from "@/lib/utils";
import { AutoRefresh } from "./auto-refresh";
import { StopButton } from "./stop-button";
import { hasRole } from "@/lib/rbac";
import { Lifecycle } from "./lifecycle";
import { ReprocessButton } from "./reprocess-button";

export default async function MeetingPage({ params, searchParams }: { params: { id: string }; searchParams: { q?: string } }) {
  const ctx = await requireCtx();
  const tz = viewerTz(ctx.user.timezone);
  const m = await db.meeting.findFirst({
    where: { id: params.id, workspaceId: ctx.workspace.id },
    include: { tasks: { orderBy: { createdAt: "asc" }, include: { owner: true } }, decisions: true },
  });
  if (!m) notFound();
  const segs = await loadSegments(m.id);
  const q = searchParams.q?.toLowerCase();
  const shown = q ? segs.filter((s) => s.text.toLowerCase().includes(q) || s.speaker.toLowerCase().includes(q)) : segs;
  const colors = ["text-purple-300", "text-emerald-400", "text-sky-300", "text-red-300", "text-amber-300"];
  const speakers = [...new Set(segs.map((s) => s.speaker))];

  return (
    <>
      {(m.status === "PROCESSING" || m.status === "RECORDING" || m.status === "SCHEDULED") && <AutoRefresh />}
      <PageHeader title={m.title} sub={`${fmtDateTime(m.startedAt, tz)} · ${m.type} · ${m.status.toLowerCase()}`}>
        {m.status === "RECORDING" && hasRole(ctx.role, "MEMBER") && <StopButton id={m.id} />}
        {segs.length > 0 && m.status !== "RECORDING" && m.status !== "PROCESSING" && hasRole(ctx.role, "MEMBER") && <ReprocessButton id={m.id} label={m.status === "FAILED" ? "Retry processing" : "Re-run extraction"} />}
        {m.tasks.some((t) => t.status === "PENDING_REVIEW") && <Button asChild><Link href="/review">Review tasks</Link></Button>}
      </PageHeader>
      <Lifecycle status={m.status} hasTranscript={segs.length > 0} fromBot={m.source === "BOT" || !!m.botProvider} />
      {m.status === "RECORDING" && <p className="mb-4 text-sm text-muted-foreground">The bot is in the call. When the meeting ends it leaves on its own, then the transcript appears here and tasks are extracted automatically. This page updates live.</p>}
      {m.error && <p className="mb-4 rounded-md border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">Something went wrong: {m.error}</p>}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card><CardHeader><CardTitle>Summary</CardTitle></CardHeader><CardBody><p className="whitespace-pre-line text-sm">{m.status === "PROCESSING" ? "Extracting…" : m.summary ?? "—"}</p></CardBody></Card>
          <Card>
            <CardHeader><CardTitle>Tasks ({m.tasks.length})</CardTitle></CardHeader>
            <div className="divide-y divide-border">
              {m.tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium">{t.title}</div>
                    <div className="text-xs text-muted-foreground">{t.owner?.name ?? t.ownerName ?? "Unassigned"} · {t.due ? t.due.toISOString().slice(0, 10) : "no deadline"}</div>
                  </div>
                  <div className="flex gap-1"><Badge tone={priorityTone[t.priority]}>{t.priority.toLowerCase()}</Badge><Badge tone={statusTone[t.status]}>{t.status.replace("_", " ").toLowerCase()}</Badge></div>
                </div>
              ))}
              {!m.tasks.length && <p className="p-4 text-sm text-muted-foreground">No tasks found.</p>}
            </div>
          </Card>
          <Card>
            <CardHeader><CardTitle>Decisions ({m.decisions.length})</CardTitle></CardHeader>
            <CardBody className="space-y-2 text-sm">
              {m.decisions.map((d) => <p key={d.id}>• {d.text}{d.decidedBy && <span className="text-muted-foreground"> — {d.decidedBy}</span>}</p>)}
              {!m.decisions.length && <p className="text-muted-foreground">None recorded.</p>}
            </CardBody>
          </Card>
          {(["openQuestions", "risks"] as const).map((k) => {
            const items = m[k] as string[];
            return items.length ? (
              <Card key={k}><CardHeader><CardTitle>{k === "risks" ? "Risks & blockers" : "Open questions"}</CardTitle></CardHeader><CardBody><ul className="list-disc space-y-1 pl-5 text-sm">{items.map((x) => <li key={x}>{x}</li>)}</ul></CardBody></Card>
            ) : null;
          })}
        </div>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Transcript</CardTitle>
            <form><input name="q" defaultValue={searchParams.q} placeholder="Search…" className="h-8 w-36 rounded-md border border-border px-2 text-xs" /></form>
          </CardHeader>
          <CardBody className="max-h-[70vh] space-y-3 overflow-auto text-sm">
            {!segs.length && <p className="text-muted-foreground">{m.status === "RECORDING" ? "The transcript appears here once the meeting ends." : m.status === "PROCESSING" ? "Transcribing…" : "No transcript yet."}</p>}
            {shown.map((s, i) => (
              <div key={i}><span className={`font-semibold ${colors[speakers.indexOf(s.speaker) % colors.length]}`}>{s.speaker}</span> <span className="text-xs text-muted-foreground">{fmtTimestamp(s.start)}</span><p>{s.text}</p></div>
            ))}
            {segs.length > 0 && !shown.length && <p className="text-muted-foreground">No matches.</p>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
