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
import { LiveTranscript } from "./live-transcript";
import { ReplySettings } from "./reply-settings";
import { StopButton } from "./stop-button";
import { hasRole } from "@/lib/rbac";
import { Lifecycle } from "./lifecycle";
import { InsightsCard } from "./insights-card";
import { computeInsights } from "@/lib/insights";
import { parseSettings } from "@/lib/settings";
import { CommentsPanel } from "./comments-panel";
import { NotesPanel } from "./notes-panel";
import { RecapActions } from "./recap-actions";
import { RepurposePanel } from "./repurpose-panel";
import { TemplatePicker } from "./template-picker";
import { TranscriptPanel } from "./transcript-panel";
import { normalizeChapters } from "@/lib/chapters";
import { aiProvider } from "@/lib/ai/extract";
import { MeetingTabs, type TabKey } from "./meeting-tabs";
import { FullNotesPanel, type Notes } from "./full-notes-panel";
import { CalendarDays, Link2 } from "lucide-react";
import { ReprocessButton } from "./reprocess-button";

export default async function MeetingPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; t?: string; tab?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const ctx = await requireCtx();
  const tz = await viewerTz(ctx.user.timezone);
  const m = await db.meeting.findFirst({
    where: { id: params.id, workspaceId: ctx.workspace.id },
    include: { tasks: { orderBy: { createdAt: "asc" }, include: { owner: true } }, decisions: true },
  });
  if (!m) notFound();
  const botAnswers = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id, entity: "meeting", entityId: m.id, action: "bot.answered" }, orderBy: { createdAt: "asc" }, take: 60 });
  const notice = await db.auditLog.findFirst({ where: { workspaceId: ctx.workspace.id, entity: "meeting", entityId: m.id, action: "bot.notice_failed" }, orderBy: { createdAt: "desc" } });
  const segs = await loadSegments(m.id);
  const q = searchParams.q?.toLowerCase();
  const shown = q ? segs.filter((s) => s.text.toLowerCase().includes(q) || s.speaker.toLowerCase().includes(q)) : segs;
  const colors = ["text-purple-300", "text-emerald-400", "text-sky-300", "text-red-300", "text-amber-300"];
  const speakers = [...new Set(segs.map((s) => s.speaker))];

  const decisions = (
    <Card>
      <CardHeader><CardTitle>Decisions ({m.decisions.length})</CardTitle></CardHeader>
      <CardBody className="space-y-2 text-sm">
        {m.decisions.map((d) => <p key={d.id}>• {d.text}{d.decidedBy && <span className="text-muted-foreground"> — {d.decidedBy}</span>}</p>)}
        {!m.decisions.length && <p className="text-muted-foreground">None recorded.</p>}
      </CardBody>
    </Card>
  );
  const risksAndQuestions = (["openQuestions", "risks"] as const).map((k) => {
    const items = m[k] as string[];
    return items.length ? (
      <Card key={k}><CardHeader><CardTitle>{k === "risks" ? "Risks & blockers" : "Open questions"}</CardTitle></CardHeader><CardBody><ul className="list-disc space-y-1 pl-5 text-sm">{items.map((x) => <li key={x}>{x}</li>)}</ul></CardBody></Card>
    ) : null;
  });

  return (
    <>
      {(m.status === "PROCESSING" || m.status === "RECORDING" || m.status === "SCHEDULED") && <AutoRefresh />}
      <PageHeader title={m.title} sub={`${fmtDateTime(m.startedAt, tz)} · ${m.type} · ${m.status.toLowerCase()}`}>
        {m.status === "RECORDING" && hasRole(ctx.role, "MEMBER") && <StopButton id={m.id} />}
        {segs.length > 0 && <TemplatePicker meetingId={m.id} type={m.type} canEdit={hasRole(ctx.role, "MEMBER") && m.status !== "RECORDING" && m.status !== "PROCESSING"} hasTranscript />}
        {(m.status === "DONE" || m.status === "REVIEW") && <RecapActions meetingId={m.id} canSend={hasRole(ctx.role, "MEMBER")} />}
        {segs.length > 0 && m.status !== "RECORDING" && m.status !== "PROCESSING" && hasRole(ctx.role, "MEMBER") && <ReprocessButton id={m.id} label={m.status === "FAILED" ? "Retry processing" : "Re-run extraction"} />}
        {segs.length > 0 && <Button variant="outline" asChild><Link href={`/ask?meeting=${m.id}`}>Ask this meeting</Link></Button>}
        {m.tasks.some((t) => t.status === "PENDING_REVIEW") && <Button asChild><Link href="/review">Review tasks</Link></Button>}
      </PageHeader>
      {notice && <p role="status" className="mb-4 rounded-md border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-300">{(notice.meta as { note?: string }).note} The bot's video tile still shows that it is recording. Tell attendees yourself, or turn chat on in Meet's host controls and the notice will be posted next time.</p>}
      {(m.status === "SCHEDULED" || m.status === "RECORDING") && m.botEnabled && hasRole(ctx.role, "MEMBER") && <ReplySettings id={m.id} initial={{ mode: m.botReply === "off" || m.botReply === "files" || m.botReply === "any" ? m.botReply : "default", notes: m.botReplyNotes ?? "" }} />}
      <Lifecycle status={m.status} hasTranscript={segs.length > 0} fromBot={m.source === "BOT" || !!m.botProvider} />
      {m.status === "RECORDING" && <LiveTranscript meetingId={m.id} />}
      {m.status === "RECORDING" && <p className="mb-4 text-sm text-muted-foreground">The bot is in the call. When the meeting ends it leaves on its own, then the transcript appears here and tasks are extracted automatically. This page updates live.</p>}
      {m.error && (m.error === "The bot recorded no speech."
        ? <p role="status" className="mb-4 rounded-md border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-300">Nothing to transcribe: the bot did not hear anyone speak. This happens when nobody joined, or the meeting was stopped before anyone talked. Send the bot to a new meeting from Calendar or Join now.</p>
        : <p className="mb-4 rounded-md border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">Something went wrong: {m.error}</p>)}
      {botAnswers.length > 0 && (
        <details className="mb-4 rounded-md border border-border bg-muted/20 p-3 text-sm">
          <summary className="cursor-pointer font-medium">The bot answered {botAnswers.length} question{botAnswers.length === 1 ? "" : "s"} (chat and spoken)</summary>
          <ul className="mt-3 space-y-3">{botAnswers.map((a) => { const x = a.meta as { question?: string; answer?: string; asker?: string | null; via?: string }; return <li key={a.id}><div className="text-muted-foreground">{x.via === "voice" ? "Spoken" : "Chat"} · {x.asker ? `${x.asker}: ` : ""}{x.question}</div><div>{x.answer}</div></li>; })}</ul>
        </details>
      )}
      {(m.status === "DONE" || m.status === "REVIEW") && (m.summary || m.executiveSummary) && <div className="mb-4"><RepurposePanel meetingId={m.id} /></div>}
      <MeetingMeta m={m} />
      <MeetingTabs
        initial={searchParams.q || searchParams.t ? "transcript" : "quick"}
        tabs={[{ key: "quick", label: "Quick notes" }, { key: "full", label: "Full notes", hint: m.fullNotes ? undefined : "AI" }, { key: "transcript", label: "Transcript", hint: segs.length ? String(segs.length) : undefined }]}
        panels={{
          quick: (
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="space-y-4 lg:col-span-3">
                <NotesPanel meetingId={m.id} summary={m.summary} executiveSummary={m.executiveSummary} keyPoints={m.keyPoints as string[]} canEdit={hasRole(ctx.role, "MEMBER")} processing={m.status === "PROCESSING"} />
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
                {decisions}
              </div>
              <div className="space-y-4 lg:col-span-2">
                <InsightsCard meetingId={m.id} i={computeInsights(segs, parseSettings(ctx.workspace.settings).trackers)} />
                <CommentsPanel meetingId={m.id} canWrite={hasRole(ctx.role, "MEMBER")} isAdmin={hasRole(ctx.role, "ADMIN")} />
                {risksAndQuestions}
              </div>
            </div>
          ),
          full: (
            <div className="max-w-4xl space-y-4">
              <FullNotesPanel meetingId={m.id} title={m.title} notes={(m.fullNotes as Notes | null) ?? null} canGenerate={hasRole(ctx.role, "MEMBER")} canEdit={hasRole(ctx.role, "MEMBER")} hasTranscript={segs.length > 0} />
              {decisions}
              {risksAndQuestions}
            </div>
          ),
          transcript: <TranscriptPanel meetingId={m.id} segs={segs.map((x, idx) => ({ idx, speaker: x.speaker, text: x.text, start: x.start }))} canEdit={hasRole(ctx.role, "MEMBER") && m.status !== "RECORDING"} query={searchParams.q} chapters={normalizeChapters(m.chapters, segs)} canMakeChapters={hasRole(ctx.role, "MEMBER") && !!aiProvider() && m.status !== "RECORDING"} />,
        }}
      />
    </>
  );
}

type Att = { name: string | null; email: string; status: string | null };

/** Who was invited and where the meeting lives: the context line every meeting-notes doc starts with. */
function MeetingMeta({ m }: { m: { attendees: unknown; calendarUrl: string | null; meetingUrl: string | null } }) {
  const att = (m.attendees as Att[]) ?? [];
  if (!att.length && !m.calendarUrl && !m.meetingUrl) return null;
  return (
    <div className="mb-5 space-y-2 text-sm">
      {att.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-muted-foreground">Invited</span>
          {att.slice(0, 14).map((a) => <span key={a.email} title={`${a.email}${a.status ? ` · ${a.status}` : ""}`} className={`rounded-md bg-muted px-2 py-0.5 text-xs ${a.status === "declined" ? "text-muted-foreground line-through" : ""}`}>{a.name ?? a.email.split("@")[0]}</span>)}
          {att.length > 14 && <span className="text-xs text-muted-foreground">+{att.length - 14} more</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        {m.calendarUrl && <a href={m.calendarUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-foreground"><CalendarDays className="h-3.5 w-3.5" aria-hidden />Calendar event</a>}
        {m.meetingUrl && <a href={m.meetingUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-foreground"><Link2 className="h-3.5 w-3.5" aria-hidden />Meeting link</a>}
      </div>
    </div>
  );
}
