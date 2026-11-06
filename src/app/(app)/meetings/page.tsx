import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FilterBar } from "@/components/filter-bar";
import { pastRange, pick } from "@/lib/filters";
import { BotToggle } from "./bot-toggle";
import { Video as HeaderIcon } from "lucide-react";

const tone = { SCHEDULED: "gray", RECORDING: "blue", PROCESSING: "amber", REVIEW: "violet", DONE: "green", FAILED: "red" } as const;

const PAGE = 25;
const STATUSES = ["RECORDING", "PROCESSING", "REVIEW", "DONE", "FAILED"] as const;
const SOURCES = ["BOT", "UPLOAD", "TRANSCRIPT"] as const;

export default async function Meetings({ searchParams }: { searchParams: { q?: string; status?: string; source?: string; when?: string; tasks?: string; sort?: string; page?: string } }) {
  const ctx = await requireCtx();
  const tz = viewerTz(ctx.user.timezone);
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
        <Card className="mb-4">
          <div className="border-b border-border px-4 py-2 text-sm font-semibold">Upcoming — bot joins when the toggle is on</div>
          <div className="divide-y divide-border">
            {scheduled.map((m) => (
              <div key={m.id} className="flex items-center justify-between p-3 text-sm">
                <div><div className="font-medium">{m.title}</div><div className="text-xs text-muted-foreground">{m.scheduledAt && fmtDateTime(m.scheduledAt, tz)}{m.seriesKey && " · recurring"}</div></div>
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
      <Card className="divide-y divide-border">
        {meetings.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{filtered ? "No meetings match these filters. Clear a filter to see more." : "No meetings yet. Paste a transcript or upload a recording."}</p>}
        {meetings.map((m) => (
          <Link key={m.id} href={`/meetings/${m.id}`} className="flex items-center justify-between p-4 hover:bg-muted/50">
            <div>
              <div className="font-medium">{m.title}</div>
              <div className="text-xs text-muted-foreground">{fmtDateTime(m.startedAt, tz)} · {m._count.tasks} tasks · {m.source.toLowerCase()}</div>
            </div>
            <Badge tone={tone[m.status]}>{m.status.toLowerCase()}</Badge>
          </Link>
        ))}
      </Card>
      {total > PAGE && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} of {total}</span>
          <span className="flex gap-2">
            {page > 1 && <Link className="rounded-md border border-border px-3 py-1.5 hover:bg-muted" href={link(page - 1)}>Newer</Link>}
            {page < pages && <Link className="rounded-md border border-border px-3 py-1.5 hover:bg-muted" href={link(page + 1)}>Older</Link>}
          </span>
        </div>
      )}
    </>
  );
}
