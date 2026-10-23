import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { TasksView } from "./tasks-view";
import { TaskCalendar } from "./task-calendar";
import { viewerTz } from "@/lib/tz";
import { IntegrationIcon } from "@/components/integration-icons";
import { SyncButton } from "../calendar/sync-button";
import { enabledCatalog } from "@/lib/integrations/enabled";

export default async function Tasks({ searchParams }: { searchParams: { owner?: string; status?: string; meeting?: string; project?: string; filter?: string; view?: string; m?: string } }) {
  const ctx = await requireCtx();
  const { owner, status, meeting, project, filter } = searchParams;
  const where = {
    workspaceId: ctx.workspace.id,
    status: status ? (status as never) : { notIn: ["PENDING_REVIEW", "REJECTED"] as never },
    ...(owner ? { ownerId: owner === "me" ? ctx.user.id : owner } : {}),
    ...(meeting ? { meetingId: meeting } : {}),
    ...(project ? { project } : {}),
    ...(filter === "overdue" ? { due: { lt: new Date() }, status: { in: ["TODO", "IN_PROGRESS"] as never } } : {}),
  };
  const [tasks, members, meetings, projRows] = await Promise.all([
    db.task.findMany({ where, include: { meeting: { select: { title: true } }, links: true }, orderBy: [{ due: { sort: "asc", nulls: "last" } }], take: 500 }),
    workspaceMembers(ctx.workspace.id),
    db.meeting.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, title: true }, orderBy: { startedAt: "desc" }, take: 50 }),
    db.task.findMany({ where: { workspaceId: ctx.workspace.id, project: { not: null } }, select: { project: true }, distinct: ["project"], take: 100 }),
  ]);
  const tools = await db.integration.findMany({ where: { workspaceId: ctx.workspace.id, kind: "PM" } });
  const toolStats = await Promise.all(tools.map(async (t) => ({
    provider: t.provider,
    label: enabledCatalog().find((c) => c.provider === t.provider)?.label ?? t.provider,
    ready: !!(t.config as Record<string, unknown>).defaultProject || t.provider === "sheets",
    synced: await db.externalTaskLink.count({ where: { provider: t.provider, task: { workspaceId: ctx.workspace.id } } }),
  })));
  const waiting = tools.length ? await db.task.count({ where: { workspaceId: ctx.workspace.id, status: { in: ["TODO", "IN_PROGRESS"] }, links: { none: {} } } }) : 0;
  const projectRows = await db.project.findMany({ where: { workspaceId: ctx.workspace.id, archived: false }, select: { name: true } });
  const projects = [...new Set([...projRows.map((p) => p.project as string), ...projectRows.map((p) => p.name)])].sort((a, b) => a.localeCompare(b));
  return (
    <>
      <PageHeader title="Tasks" sub="Everything that was promised, in one place." />
      {toolStats.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/50 p-3 text-sm">
          {toolStats.map((t) => (
            <span key={t.provider} className="flex items-center gap-2">
              <IntegrationIcon provider={t.provider} size={26} className="rounded-lg" />
              <span className="font-medium">{t.label}</span>
              <span className="text-xs text-muted-foreground">{t.ready ? `${t.synced} synced` : <Link href="/integrations" className="text-amber-400 underline underline-offset-4">choose a {t.provider === "notion" ? "database" : "project"} to start syncing</Link>}</span>
            </span>
          ))}
          {waiting > 0 && <span className="text-xs text-amber-400">{waiting} waiting to sync</span>}
          <span className="ml-auto"><SyncButton url="/api/integrations/sync" /></span>
        </div>
      )}
      <form className="mb-4 flex flex-wrap gap-2 text-sm">
        <select name="owner" defaultValue={owner ?? ""} className="h-9 rounded-md border border-border px-2"><option value="">All owners</option><option value="me">Me</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <select name="status" defaultValue={status ?? ""} className="h-9 rounded-md border border-border px-2"><option value="">Open + done</option>{["TODO", "IN_PROGRESS", "DONE"].map((s) => <option key={s}>{s}</option>)}</select>
        <select name="meeting" defaultValue={meeting ?? ""} className="h-9 rounded-md border border-border px-2"><option value="">All meetings</option>{meetings.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select>
        {projects.length > 0 && <select name="project" defaultValue={project ?? ""} className="h-9 rounded-md border border-border px-2"><option value="">All projects</option>{projects.map((p) => <option key={p}>{p}</option>)}</select>}
        <select name="view" defaultValue={searchParams.view ?? "board"} className="h-9 rounded-md border border-border px-2"><option value="board">Kanban</option><option value="table">Table</option><option value="calendar">Calendar</option></select>
        <button className="h-9 rounded-md bg-primary px-3 text-primary-foreground">Filter</button>
        <Link href="/tasks" className="self-center text-xs text-muted-foreground">Reset</Link>
      </form>
      {searchParams.view === "calendar" ? <TaskCalendar tasks={tasks.map((t) => ({ id: t.id, title: t.title, due: t.due, status: t.status, owner: members.find((m) => m.id === t.ownerId)?.name ?? t.ownerName }))} tz={viewerTz(ctx.user.timezone)} month={searchParams.m} base={searchParams} /> : <TasksView
        view={searchParams.view === "table" ? "table" : "board"}
        canEdit={hasRole(ctx.role, "MEMBER")}
        members={members.map((m) => ({ id: m.id, name: m.name }))}
        projects={projects}
        tasks={tasks.map((t) => ({
          id: t.id, ownerId: t.ownerId, project: t.project, title: t.title, status: t.status, priority: t.priority, due: t.due?.toISOString().slice(0, 10) ?? null,
          owner: members.find((m) => m.id === t.ownerId)?.name ?? t.ownerName, meeting: t.meeting?.title ?? null,
          link: t.links[0] ? { provider: t.links[0].provider, url: t.links[0].url } : null,
          recurrence: t.recurrence, description: t.description, sourceQuote: t.sourceQuote,
        }))}
      />}
    </>
  );
}
