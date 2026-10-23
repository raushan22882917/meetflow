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
import { AlertTriangle, CheckCircle2, ClipboardCheck, ListTodo } from "lucide-react";

const open = ["TODO", "IN_PROGRESS"] as const;

export default async function Dashboard() {
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  const tz = viewerTz(ctx.user.timezone);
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

  const stat = (label: string, value: string | number, Icon: typeof ListTodo, tint: string, href?: string, valueTone = "") => {
    const body = (
      <div className="flex items-center gap-4 p-5">
        <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tint}`}><Icon className="h-5 w-5" /></div>
        <div><div className={`text-3xl font-bold tracking-tight ${valueTone}`}>{value}</div><div className="text-sm text-muted-foreground">{label}</div></div>
      </div>
    );
    return <Card className="transition-all hover:-translate-y-0.5 hover:shadow-md">{href ? <Link href={href} className="block">{body}</Link> : body}</Card>;
  };
  return (
    <>
      <PageHeader title={`Hi ${ctx.user.name?.split(" ")[0] ?? "there"} 👋`} sub={ctx.workspace.name} />
      <GettingStarted steps={steps} />
      {hasRole(ctx.role, "MEMBER") && <div id="join" className="scroll-mt-20"><JoinNow /></div>}
      {live.length > 0 && (
        <>
          <AutoRefresh />
          <Card className="mb-5 border-sky-400/30">
            <CardHeader><CardTitle>Happening now</CardTitle></CardHeader>
            <div className="divide-y divide-border">
              {live.map((m) => (
                <Link key={m.id} href={`/meetings/${m.id}`} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/30">
                  <span className="font-medium">{m.title}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
                    {m.status === "RECORDING" ? "Bot is recording" : "Transcribing and finding tasks"}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stat("Open tasks", openCount, ListTodo, "bg-brand/10 text-brand ", "/tasks")}
        {stat("Overdue", overdue.length, AlertTriangle, "bg-red-500/10 text-red-400 ", "/tasks?filter=overdue", overdue.length ? "text-red-400 " : "")}
        {stat("Awaiting review", pending, ClipboardCheck, "bg-amber-500/10 text-amber-300 ", "/review", pending ? "text-amber-300 " : "")}
        {stat("Completion rate", `${rate}%`, CheckCircle2, "bg-emerald-500/10 text-emerald-400 ")}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader><CardTitle>Promises made vs kept (8 weeks)</CardTitle></CardHeader><CardBody>{chartEmpty ? <div className="grid h-56 place-items-center text-center text-sm text-muted-foreground"><div><p className="font-medium text-foreground">Nothing to chart yet</p><p className="mt-1 max-w-xs">After your first meeting, this shows how many promises were made and how many were kept each week.</p></div></div> : <CompletionChart data={chart} />}</CardBody></Card>
        <Card>
          <CardHeader><CardTitle>Upcoming meetings</CardTitle></CardHeader>
          <CardBody className="space-y-2 text-sm">
            {upcoming.map((m) => <div key={m.id} className="flex justify-between"><span>{m.title}</span><span className="text-muted-foreground">{m.scheduledAt && fmtDateTime(m.scheduledAt, tz)}</span></div>)}
            {!upcoming.length && <p className="text-muted-foreground">None scheduled. Connect a calendar in Integrations.</p>}
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Open tasks</CardTitle><Link className="text-xs font-medium text-brand hover:underline" href="/tasks">All tasks</Link></CardHeader>
          <div className="divide-y divide-border">
            {recentTasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between p-3 text-sm transition-colors hover:bg-muted/30">
                <span>{t.title}</span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">{t.owner?.name ?? t.ownerName ?? "Unassigned"} {t.due && <Badge tone={t.due < now ? "red" : "gray"}>{t.due.toISOString().slice(0, 10)}</Badge>}</span>
              </div>
            ))}
            {!recentTasks.length && <p className="p-4 text-sm text-muted-foreground">No open tasks.</p>}
          </div>
        </Card>
        <Card>
          <CardHeader><CardTitle>Recent meetings</CardTitle></CardHeader>
          <CardBody className="space-y-2 text-sm">
            {recentMeetings.map((m) => (
              <Link key={m.id} href={`/meetings/${m.id}`} className="flex items-center justify-between gap-2 hover:text-brand">
                <span className="truncate hover:underline">{m.title}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {m.status === "FAILED" ? <Badge tone="red">failed</Badge> : m.status === "REVIEW" ? <Badge tone="amber">review</Badge> : m.status === "DONE" ? <>{m._count.tasks} tasks</> : m.status.toLowerCase()}
                </span>
              </Link>
            ))}
            {!recentMeetings.length && <Link href="/calendar?add=schedule" className="font-medium text-brand hover:underline">Add your first meeting →</Link>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
