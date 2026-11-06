import { FilterBar } from "@/components/filter-bar";
import { dueRange, pick } from "@/lib/filters";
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
import { ListTodo as HeaderIcon } from "lucide-react";

export default async function Tasks({ searchParams }: { searchParams: { owner?: string; status?: string; meeting?: string; project?: string; filter?: string; view?: string; m?: string; q?: string; priority?: string; due?: string } }) {
  const ctx = await requireCtx();
  const { owner, meeting, project } = searchParams;
  const status = pick(searchParams.status, ["TODO", "IN_PROGRESS", "DONE"] as const);
  const priority = pick(searchParams.priority, ["HIGH", "MEDIUM", "LOW"] as const);
  const dueKey = searchParams.filter === "overdue" ? "overdue" : searchParams.due; // old ?filter=overdue links still work
  const due = dueRange(dueKey);
  const q = searchParams.q?.trim();
  const where = {
    workspaceId: ctx.workspace.id,
    status: dueKey === "overdue" && !status ? { in: ["TODO", "IN_PROGRESS"] as never } : status ?? { notIn: ["PENDING_REVIEW", "REJECTED"] as never },
    ...(priority ? { priority } : {}),
    ...(due === null ? { due: null } : due ? { due } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { description: { contains: q, mode: "insensitive" as const } }, { ownerName: { contains: q, mode: "insensitive" as const } }] } : {}),
    ...(owner ? { ownerId: owner === "me" ? ctx.user.id : owner } : {}),
    ...(meeting ? { meetingId: meeting } : {}),
    ...(project ? { project } : {}),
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
      <PageHeader icon={HeaderIcon} eyebrow="Tasks" title="Tasks" sub="Everything that was promised, in one place." />
      {toolStats.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-border bg-card/50 px-4 py-3 text-sm shadow-soft">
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
      <FilterBar resetKeys={["view"]} fields={[
        { name: "q", type: "search", placeholder: "Search tasks…" },
        { name: "owner", type: "select", label: "All owners", options: [{ value: "me", label: "Me" }, ...members.map((m) => ({ value: m.id, label: m.name ?? "Member" }))] },
        { name: "status", type: "select", label: "Any status", options: [{ value: "TODO", label: "To do" }, { value: "IN_PROGRESS", label: "In progress" }, { value: "DONE", label: "Done" }] },
        { name: "priority", type: "select", label: "Any priority", options: [{ value: "HIGH", label: "High" }, { value: "MEDIUM", label: "Medium" }, { value: "LOW", label: "Low" }] },
        { name: "due", type: "select", label: "Any due date", options: [{ value: "overdue", label: "Overdue" }, { value: "today", label: "Due today" }, { value: "week", label: "Next 7 days" }, { value: "month", label: "Next 30 days" }, { value: "none", label: "No due date" }] },
        { name: "meeting", type: "select", label: "All meetings", options: meetings.map((m) => ({ value: m.id, label: m.title })) },
        ...(projects.length ? [{ name: "project", type: "select" as const, label: "All projects", options: projects.map((p) => ({ value: p, label: p })) }] : []),
        { name: "view", type: "select", label: "Kanban", options: [{ value: "table", label: "Table" }, { value: "calendar", label: "Calendar" }] },
      ]} />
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
