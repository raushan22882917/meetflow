import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { hasRole } from "@/lib/rbac";
import type { Ctx } from "@/lib/session";
import { workspaceMembers } from "@/components/members";
import { viewerTz } from "@/lib/tz";
import { IntegrationIcon } from "@/components/integration-icons";
import { enabledCatalog } from "@/lib/integrations/enabled";
import { loadTaskSchema, rowInclude, toRow } from "@/lib/task-update";
import { DEFAULT_VIEWS, normalizeConfig, VIEW_TYPES, type Color, type FilterGroup, type Rule, type View, type ViewType } from "@/lib/task-db";
import { SyncButton } from "../calendar/sync-button";
import { TaskDatabase } from "./db/task-database";

type SP = Record<string, string | undefined>;
const HEX: [string, Color][] = [["#6366f1", "purple"], ["#10b981", "green"], ["#f59e0b", "orange"], ["#ef4444", "red"], ["#0ea5e9", "blue"], ["#a855f7", "purple"], ["#14b8a6", "green"]];

/** Old /tasks?project=…&owner=… links (projects page, command palette, emails) become a temporary filter on top of the view. */
function linkFilter(sp: SP, names: { project?: string; owner?: string; meeting?: string }): { filter: FilterGroup | null; label: string } {
  const rules: Rule[] = [];
  const label: string[] = [];
  const add = (prop: string, cond: Rule["cond"], value: unknown, l: string) => { rules.push({ kind: "rule", id: `u${rules.length}`, prop, cond, value }); label.push(l); };
  if (sp.project) add("project", "is", [sp.project], `Project: ${sp.project}`);
  if (sp.owner) add("assignees", "contains", [sp.owner === "me" ? "__me__" : sp.owner], `Assignee: ${sp.owner === "me" ? "me" : names.owner ?? "member"}`);
  if (sp.meeting) add("meeting", "is", [sp.meeting], `Meeting: ${names.meeting ?? "meeting"}`);
  const due = sp.filter === "overdue" ? "overdue" : sp.due;
  if (due === "none") add("due", "is_empty", undefined, "No due date");
  else if (due) { const w = ({ overdue: "overdue", today: "today", week: "next_week", month: "next_month" } as Record<string, string>)[due]; if (w) add("due", "within", w, `Due: ${due}`); }
  if (sp.status && ["TODO", "IN_PROGRESS", "DONE"].includes(sp.status)) add("status", "is", [sp.status], `Status: ${sp.status.toLowerCase().replace("_", " ")}`);
  if (sp.priority && ["HIGH", "MEDIUM", "LOW"].includes(sp.priority)) add("priority", "is", [sp.priority], `Priority: ${sp.priority.toLowerCase()}`);
  return { filter: rules.length ? { kind: "group", id: "url", op: "and", rules } : null, label: label.join(" · ") };
}

export async function TasksDatabasePage({ ctx, sp, openId, full }: { ctx: Ctx; sp: SP; openId?: string; full?: boolean }) {
  const ws = ctx.workspace.id;
  let viewRows = await db.taskView.findMany({ where: { workspaceId: ws }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  if (!viewRows.length) {
    await db.taskView.createMany({ data: DEFAULT_VIEWS.map((v, i) => ({ workspaceId: ws, name: v.name, type: v.type, position: i, config: normalizeConfig(v.config, v.type) as unknown as Prisma.InputJsonValue })) });
    viewRows = await db.taskView.findMany({ where: { workspaceId: ws }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  }
  const [tasks, members, meetings, projectRows, schema, templates, counts, tools] = await Promise.all([
    db.task.findMany({ where: { workspaceId: ws, status: { in: ["TODO", "IN_PROGRESS", "DONE"] } }, include: rowInclude, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 3000 }),
    workspaceMembers(ws),
    db.meeting.findMany({ where: { workspaceId: ws }, select: { id: true, title: true }, orderBy: { startedAt: "desc" }, take: 200 }),
    db.project.findMany({ where: { workspaceId: ws, archived: false }, select: { name: true, color: true }, orderBy: { name: "asc" } }),
    loadTaskSchema(ws),
    db.taskTemplate.findMany({ where: { workspaceId: ws }, orderBy: { createdAt: "asc" } }),
    db.comment.groupBy({ by: ["taskId"], where: { workspaceId: ws, taskId: { not: null } }, _count: true }),
    db.integration.findMany({ where: { workspaceId: ws, kind: "PM" } }),
  ]);
  const projectNames = new Set(projectRows.map((p) => p.name));
  for (const t of tasks) if (t.project && !projectNames.has(t.project)) { projectNames.add(t.project); projectRows.push({ name: t.project, color: "#6366f1" }); }
  const meetingOpts = meetings.map((m) => ({ id: m.id, name: m.title, color: "gray" as Color }));
  for (const t of tasks) if (t.meetingId && t.meeting && !meetingOpts.some((m) => m.id === t.meetingId)) meetingOpts.push({ id: t.meetingId, name: t.meeting.title, color: "gray" });

  const toolStats = await Promise.all(tools.map(async (t) => ({
    provider: t.provider,
    label: enabledCatalog().find((c) => c.provider === t.provider)?.label ?? t.provider,
    ready: !!(t.config as Record<string, unknown>).defaultProject || t.provider === "sheets",
    synced: await db.externalTaskLink.count({ where: { provider: t.provider, task: { workspaceId: ws } } }),
  })));
  const waiting = tools.length ? await db.task.count({ where: { workspaceId: ws, status: { in: ["TODO", "IN_PROGRESS"] }, links: { none: {} } } }) : 0;
  const header = toolStats.length > 0 ? (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-border bg-card/50 px-4 py-2.5 text-sm shadow-soft">
      {toolStats.map((t) => (
        <span key={t.provider} className="flex items-center gap-2">
          <IntegrationIcon provider={t.provider} size={24} className="rounded-lg" />
          <span className="font-medium">{t.label}</span>
          <span className="text-xs text-muted-foreground">{t.ready ? `${t.synced} synced` : <Link href="/integrations" className="text-amber-400 underline underline-offset-4">choose a {t.provider === "notion" ? "database" : "project"} to start syncing</Link>}</span>
        </span>
      ))}
      {waiting > 0 && <span className="text-xs text-amber-400">{waiting} waiting to sync</span>}
      <span className="ml-auto"><SyncButton url="/api/integrations/sync" /></span>
    </div>
  ) : null;

  const views: View[] = viewRows.map((v) => { const type = (VIEW_TYPES as readonly string[]).includes(v.type) ? (v.type as ViewType) : "table"; return { id: v.id, name: v.name, type, position: v.position, config: normalizeConfig(v.config, type) }; });
  const lf = linkFilter(sp, { owner: members.find((m) => m.id === sp.owner)?.name, meeting: meetings.find((m) => m.id === sp.meeting)?.title });
  const open = openId ?? sp.open;
  return (
    <TaskDatabase
      key={ws}
      rows={tasks.map((t) => toRow(t, counts.find((c) => c.taskId === t.id)?._count ?? 0))}
      views={views}
      custom={schema.properties}
      statuses={schema.statuses}
      tags={schema.tags}
      members={members.map((m) => ({ id: m.id, name: m.name, email: m.email }))}
      meetings={meetingOpts}
      projects={projectRows.map((p) => ({ id: p.name, name: p.name, color: HEX.find(([h]) => h === p.color)?.[1] ?? "gray" }))}
      templates={templates.map((t) => ({ id: t.id, name: t.name, data: (t.data ?? {}) as Record<string, unknown> }))}
      me={ctx.user.id}
      tz={await viewerTz(ctx.user.timezone)}
      canEdit={hasRole(ctx.role, "MEMBER")}
      initialOpen={open ? { id: open, mode: full || sp.full === "1" ? "full" : "peek" } : null}
      urlFilter={lf.filter}
      urlFilterLabel={lf.label}
      initialQuery={sp.q}
      autoNew={sp.new === "1"}
      header={header}
    />
  );
}
