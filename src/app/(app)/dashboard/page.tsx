import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CompletionChart } from "./chart";
import { JoinNow } from "./join-now";
import { GettingStarted } from "./getting-started";
import { hasRole } from "@/lib/rbac";
import { AutoRefresh } from "../meetings/[id]/auto-refresh";
import { AlertTriangle, CalendarDays, CheckCircle2, ClipboardCheck, ListTodo, Plus, Radio, TrendingUp, Video } from "lucide-react";
import { DateBlock, EmptyState, Initials, StatCard } from "@/components/ui/app-ui";

const open = ["TODO", "IN_PROGRESS"] as const;

export default async function Dashboard() {
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  const tz = await viewerTz(ctx.user.timezone);
  const now = new Date();
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = new Date(now.getTime() - (7 - i) * 7 * 86400000);
    return { end, start: new Date(end.getTime() - 7 * 86400000) };
  });
  const [openCount, overdue, upcoming, pending, recentTasks, recentMeetings, created, done, live] = await Promise.all([
    db.task.count({ where: { workspaceId: ws, status: { in: [...open] } } }),
    db.task.findMany({ where: { workspaceId: ws, status: { in: [...open] }, due: { lt: now } }, include: { owner: true }, orderBy: { due: "asc" }, take: 8 }),
    db.meeting.findMany({ where: { workspaceId: ws, scheduledAt: { gte: now } }, orderBy: { scheduledAt: "asc" }, take: 5 }),
    db.task.count({ where: { workspaceId: ws, status: "PENDING_REVIEW" } }),
    db.task.findMany({ where: { workspaceId: ws, status: { in: [...open] } }, include: { owner: true }, orderBy: { due: { sort: "asc", nulls: "last" } }, take: 8 }),
    db.meeting.findMany({ where: { workspaceId: ws, startedAt: { lte: now }, status: { notIn: ["SCHEDULED"] } }, orderBy: { startedAt: "desc" }, take: 6, include: { _count: { select: { tasks: true } } } }),
    db.task.findMany({ where: { workspaceId: ws, createdAt: { gte: weeks[0].start }, status: { not: "REJECTED" } }, select: { createdAt: true } }),
    db.task.findMany({ where: { workspaceId: ws, completedAt: { gte: weeks[0].start } }, select: { completedAt: true } }),
    db.meeting.findMany({ where: { workspaceId: ws, status: { in: ["RECORDING", "PROCESSING"] } }, orderBy: { startedAt: "desc" }, take: 5 }),
  ]);
  const [integ, members, botMeetings, approved, invites] = await Promise.all([
    db.integration.findMany({ where: { workspaceId: ws }, select: { provider: true, kind: true } }),
    db.membership.count({ where: { workspaceId: ws } }),
    db.meeting.count({ where: { workspaceId: ws, status: { in: ["REVIEW", "DONE"] } } }),
    db.task.count({ where: { workspaceId: ws, status: { in: ["TODO", "IN_PROGRESS", "DONE"] } } }),
    db.invite.count({ where: { workspaceId: ws } }),
  ]);
  const steps = [
    { key: "cal", label: "Connect your calendar", desc: "Meetings with a video link show up and the bot joins them on time.", href: "/integrations", done: integ.some((i) => i.kind === "CALENDAR") },
    { key: "meeting", label: "Run your first meeting", desc: "Send the bot to a call, paste a transcript or upload a recording.", href: "/calendar?add=schedule", done: botMeetings > 0 },
    { key: "review", label: "Approve your first tasks", desc: "Review what the AI found. Nothing is sent anywhere until you approve.", href: "/review", done: approved > 0 },
    { key: "tool", label: "Connect a project tool or chat app", desc: "Optional: Notion, Jira, Slack and more. Notemaker also has its own task board.", href: "/integrations", done: integ.some((i) => i.kind !== "CALENDAR") },
    { key: "team", label: "Invite a teammate", desc: "Owners get their tasks and reminders.", href: "/team", done: members > 1 || invites > 0 },
  ];
  const chartEmpty = created.length === 0 && done.length === 0;
  const chart = weeks.map((w) => {
    const c = created.filter((t) => t.createdAt > w.start && t.createdAt <= w.end).length;
    const d = done.filter((t) => t.completedAt! > w.start && t.completedAt! <= w.end).length;
    return { week: w.end.toLocaleDateString("en", { month: "short", day: "numeric" }), created: c, completed: d };
  });
  const total = await db.task.count({ where: { workspaceId: ws, status: { notIn: ["PENDING_REVIEW", "REJECTED"] } } });
  const completed = await db.task.count({ where: { workspaceId: ws, status: "DONE" } });
  const rate = total ? Math.round((completed / total) * 100) : 0;

  return (
    <>
      <PageHeader eyebrow={now.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long", timeZone: tz })} title={`Hi ${ctx.user.name?.split(" ")[0] ?? "there"} 👋`} sub={`${ctx.workspace.name} · ${openCount} open task${openCount === 1 ? "" : "s"}${pending ? `, ${pending} waiting for your review` : ""}`}>
        {pending > 0 && <Link href="/review" className="inline-flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3.5 py-2 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-400/15"><ClipboardCheck className="h-4 w-4" />Review {pending} task{pending === 1 ? "" : "s"}</Link>}
        {hasRole(ctx.role, "MEMBER") && <Link href="/calendar?add=schedule" className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground shadow-md transition-colors hover:bg-primary/90"><Plus className="h-4 w-4" />Add meeting</Link>}
      </PageHeader>
      <GettingStarted steps={steps} />
      {hasRole(ctx.role, "MEMBER") && <div id="join" className="scroll-mt-20"><JoinNow /></div>}
      {live.length > 0 && (
        <>
          <AutoRefresh />
          <Card className="mb-6 overflow-hidden border-sky-400/25">
            <CardHeader className="bg-sky-400/[0.04]"><CardTitle className="flex items-center gap-2"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400/70" /><span className="relative h-2 w-2 rounded-full bg-sky-400" /></span>Happening now</CardTitle></CardHeader>
            <div className="divide-y divide-border">
              {live.map((m) => (
                <Link key={m.id} href={`/meetings/${m.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-white/[0.03]">
                  <span className="flex min-w-0 items-center gap-3"><Radio className="h-4 w-4 shrink-0 text-sky-300" aria-hidden /><span className="truncate font-medium">{m.title}</span></span>
                  <Badge tone={m.status === "RECORDING" ? "blue" : "amber"}>{m.status === "RECORDING" ? "Recording" : "Finding tasks"}</Badge>
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open tasks" value={openCount} icon={ListTodo} href="/tasks" hint="To do and in progress" />
        <StatCard label="Overdue" value={overdue.length} icon={AlertTriangle} href="/tasks?filter=overdue" tone={overdue.length ? "red" : "default"} hint={overdue.length ? "Past their due date" : "Nothing late"} />
        <StatCard label="To review" value={pending} icon={ClipboardCheck} href="/review" tone={pending ? "amber" : "default"} hint={pending ? "Found by AI, not sent yet" : "All caught up"} />
        <StatCard label="Completion" value={`${rate}%`} icon={CheckCircle2} tone={rate >= 70 ? "green" : "default"} hint={`${completed} of ${total} tasks done`}>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-emerald-400/80" style={{ width: `${rate}%` }} /></div>
        </StatCard>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Promises made vs kept</CardTitle><span className="text-xs text-muted-foreground">Last 8 weeks</span></CardHeader>
          <CardBody>{chartEmpty ? <EmptyState icon={TrendingUp} title="Nothing to chart yet" body="After your first meeting, this shows how many promises were made and how many were kept each week." className="py-10" /> : <CompletionChart data={chart} />}</CardBody>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Upcoming meetings</CardTitle><Link className="text-xs text-muted-foreground hover:text-foreground" href="/calendar">Calendar</Link></CardHeader>
          {upcoming.length ? (
            <ul className="divide-y divide-border">
              {upcoming.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  {m.scheduledAt && <DateBlock date={m.scheduledAt} tz={tz} />}
                  <div className="min-w-0"><p className="truncate font-medium">{m.title}</p><p className="text-xs text-muted-foreground">{m.scheduledAt && m.scheduledAt.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", timeZone: tz })}{m.botEnabled ? " · bot joins" : ""}</p></div>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={CalendarDays} title="Nothing scheduled" body="Connect a calendar and meetings with a video link show up here." action={<Link href="/integrations" className="text-sm font-medium underline underline-offset-4">Connect a calendar</Link>} className="py-10" />}
        </Card>
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader><CardTitle>Open tasks</CardTitle><Link className="text-xs text-muted-foreground hover:text-foreground" href="/tasks">All tasks →</Link></CardHeader>
          {recentTasks.length ? (
            <ul className="divide-y divide-border">
              {recentTasks.map((t) => {
                const who = t.owner?.name ?? t.ownerName ?? "Unassigned";
                return (
                  <li key={t.id}>
                    <Link href={`/tasks?q=${encodeURIComponent(t.title)}`} className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-white/[0.03]">
                      <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${t.status === "IN_PROGRESS" ? "border-sky-400/80 border-r-transparent" : "border-white/25"}`} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex"><Initials name={who} className="h-5 w-5 text-[9px]" />{who}</span>
                      {t.due && <Badge tone={t.due < now ? "red" : "gray"} className="shrink-0">{t.due.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: tz })}</Badge>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState icon={ListTodo} title="No open tasks" body="Tasks you approve from meetings show up here until they're done." className="py-10" />}
        </Card>
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Recent meetings</CardTitle><Link className="text-xs text-muted-foreground hover:text-foreground" href="/meetings">All →</Link></CardHeader>
          {recentMeetings.length ? (
            <ul className="divide-y divide-border">
              {recentMeetings.map((m) => (
                <li key={m.id}>
                  <Link href={`/meetings/${m.id}`} className="flex items-center justify-between gap-2 px-5 py-3 text-sm transition-colors hover:bg-white/[0.03]">
                    <span className="min-w-0"><span className="block truncate font-medium">{m.title}</span><span className="text-xs text-muted-foreground">{m.startedAt.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: tz })}</span></span>
                    <span className="shrink-0">{m.status === "FAILED" ? <Badge tone="red">Failed</Badge> : m.status === "REVIEW" ? <Badge tone="amber">Review</Badge> : m.status === "DONE" ? <Badge tone="gray">{m._count.tasks} task{m._count.tasks === 1 ? "" : "s"}</Badge> : <Badge tone="blue">{m.status[0] + m.status.slice(1).toLowerCase()}</Badge>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Video} title="No meetings yet" action={<Link href="/calendar?add=schedule" className="text-sm font-medium underline underline-offset-4">Add your first meeting</Link>} className="py-10" />}
        </Card>
      </div>
    </>
  );
}
