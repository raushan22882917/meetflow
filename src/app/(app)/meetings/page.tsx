import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { fmtTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FilterBar } from "@/components/filter-bar";
import { pastRange, pick } from "@/lib/filters";
import { BotToggle } from "./bot-toggle";
import { Video as HeaderIcon } from "lucide-react";
import { Bot, CalendarClock, ChevronRight, FileText, ListChecks, SearchX, Upload, Video } from "lucide-react";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { DateBlock, EmptyState } from "@/components/ui/app-ui";

const SRC_ICON = { BOT: Bot, UPLOAD: Upload, TRANSCRIPT: FileText } as const;
const SRC_LABEL = { BOT: "Bot recorded", UPLOAD: "Uploaded", TRANSCRIPT: "Transcript" } as const;

const tone = { SCHEDULED: "gray", RECORDING: "blue", PROCESSING: "amber", REVIEW: "violet", DONE: "green", FAILED: "red" } as const;

const PAGE = 25;
const STATUSES = ["RECORDING", "PROCESSING", "REVIEW", "DONE", "FAILED"] as const;
const SOURCES = ["BOT", "UPLOAD", "TRANSCRIPT"] as const;

export default async function Meetings(
  props: { searchParams: Promise<{ q?: string; status?: string; source?: string; when?: string; tasks?: string; sort?: string; page?: string }> }
) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  const tz = await viewerTz(ctx.user.timezone);
  const q = searchParams.q?.trim();
  const scheduled = await db.meeting.findMany({ where: { workspaceId: ctx.workspace.id, status: "SCHEDULED" }, orderBy: { scheduledAt: "asc" }, take: 20 });
  const status = pick(searchParams.status, STATUSES);
  const source = pick(searchParams.source, SOURCES);
  const range = pastRange(searchParams.when);
  const page = Math.max(1, Math.min(400, Number(searchParams.page) || 1));
  const where = {
    workspaceId: ctx.workspace.id,
    status: status ?? { not: "SCHEDULED" as const },
    ...(source ? { source } : {}),
    ...(range ? { startedAt: range } : {}),
    ...(searchParams.tasks === "with" ? { tasks: { some: {} } } : searchParams.tasks === "none" ? { tasks: { none: {} } } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { summary: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const [total, meetings] = await Promise.all([
    db.meeting.count({ where }),
    db.meeting.findMany({ where, orderBy: { startedAt: searchParams.sort === "old" ? "asc" : "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { _count: { select: { tasks: true } } } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const filtered = !!(q || status || source || range || searchParams.tasks);
  const link = (n: number) => { const p = new URLSearchParams(Object.entries(searchParams).filter(([, v]) => v) as [string, string][]); p.set("page", String(n)); return `/meetings?${p}`; };
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Meetings" title="Meetings" sub="Transcripts, summaries and the tasks they produced.">
        {hasRole(ctx.role, "MEMBER") && <Button asChild><Link href="/calendar?add=schedule">Add meeting</Link></Button>}
      </PageHeader>
      {scheduled.length > 0 && (
        <Card className="mb-6 overflow-hidden">
          <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-muted-foreground" />Upcoming</CardTitle><span className="text-xs text-muted-foreground">The bot joins when the switch is on</span></CardHeader>
          <div className="divide-y divide-border">
            {scheduled.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="flex min-w-0 items-center gap-3">{m.scheduledAt && <DateBlock date={m.scheduledAt} tz={tz} />}<div className="min-w-0"><div className="truncate font-medium">{m.title}</div><div className="text-xs text-muted-foreground">{m.scheduledAt && fmtTime(m.scheduledAt, tz)}{m.seriesKey && " · recurring"}</div></div></div>
                <BotToggle id={m.id} enabled={m.botEnabled} disabled={!hasRole(ctx.role, "MEMBER")} />
              </div>
            ))}
          </div>
        </Card>
      )}
      <FilterBar fields={[
        { name: "q", type: "search", placeholder: "Search title or summary…" },
        { name: "status", type: "select", label: "Any status", options: STATUSES.map((s) => ({ value: s, label: s[0] + s.slice(1).toLowerCase() })) },
        { name: "source", type: "select", label: "Any source", options: [{ value: "BOT", label: "Bot recorded" }, { value: "UPLOAD", label: "Uploaded recording" }, { value: "TRANSCRIPT", label: "Pasted transcript" }] },
        { name: "when", type: "select", label: "Any time", options: [{ value: "today", label: "Today" }, { value: "7d", label: "Last 7 days" }, { value: "30d", label: "Last 30 days" }, { value: "90d", label: "Last 90 days" }] },
        { name: "tasks", type: "select", label: "Tasks: any", options: [{ value: "with", label: "Has tasks" }, { value: "none", label: "No tasks" }] },
        { name: "sort", type: "select", label: "Newest first", options: [{ value: "old", label: "Oldest first" }] },
      ]} />
      <Card className="overflow-hidden">
        {meetings.length === 0 && (filtered
          ? <EmptyState icon={SearchX} title="No meetings match these filters" body="Clear a filter to see more." />
          : <EmptyState icon={Video} title="No meetings yet" body="Send the bot to a call, paste a transcript or upload a recording. Action items show up here." action={hasRole(ctx.role, "MEMBER") ? <Button asChild><Link href="/calendar?add=schedule">Add your first meeting</Link></Button> : undefined} />)}
        <ul className="divide-y divide-border">
          {meetings.map((m) => {
            const Src = SRC_ICON[m.source as keyof typeof SRC_ICON] ?? FileText;
            return (
              <li key={m.id}>
                <Link href={`/meetings/${m.id}`} className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-white/[0.03]">
                  <DateBlock date={m.startedAt} tz={tz} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{m.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{fmtTime(m.startedAt, tz)}</span>
                      <span className="flex items-center gap-1"><Src className="h-3 w-3" aria-hidden />{SRC_LABEL[m.source as keyof typeof SRC_LABEL] ?? m.source.toLowerCase()}</span>
                      <span className="flex items-center gap-1"><ListChecks className="h-3 w-3" aria-hidden />{m._count.tasks} task{m._count.tasks === 1 ? "" : "s"}</span>
                    </div>
                  </div>
                  <Badge tone={tone[m.status]} className="shrink-0">{m.status[0] + m.status.slice(1).toLowerCase()}</Badge>
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:block" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
      {total > PAGE && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} of {total}</span>
          <span className="flex gap-2">
            {page > 1 && <Link className="rounded-lg border border-border px-3 py-1.5 hover:bg-white/[0.05]" href={link(page - 1)}>Newer</Link>}
            {page < pages && <Link className="rounded-lg border border-border px-3 py-1.5 hover:bg-white/[0.05]" href={link(page + 1)}>Older</Link>}
          </span>
        </div>
      )}
    </>
  );
}
