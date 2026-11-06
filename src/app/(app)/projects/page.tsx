import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { ProjectActions, NewProject } from "./project-actions";
import { FolderKanban as HeaderIcon } from "lucide-react";

export default async function Projects() {
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  const [projects, groups] = await Promise.all([
    db.project.findMany({ where: { workspaceId: ws }, orderBy: [{ archived: "asc" }, { name: "asc" }] }),
    db.task.groupBy({ by: ["project", "status"], where: { workspaceId: ws, project: { not: null }, status: { in: ["TODO", "IN_PROGRESS", "DONE"] } }, _count: true }),
  ]);
  const stat = (name: string) => {
    const g = groups.filter((x) => x.project?.toLowerCase() === name.toLowerCase());
    const n = (s: string) => g.find((x) => x.status === s)?._count ?? 0;
    const done = n("DONE"), open = n("TODO") + n("IN_PROGRESS");
    return { done, open, pct: done + open ? Math.round((done / (done + open)) * 100) : 0 };
  };
  const canEdit = hasRole(ctx.role, "MEMBER");
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Tasks" title="Projects" sub="Group tasks from many meetings and see how each is going.">{canEdit && <NewProject />}</PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => {
          const s = stat(p.name);
          return (
            <Card key={p.id} className={`p-4 ${p.archived ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <Link href={`/tasks?project=${encodeURIComponent(p.name)}`} className="flex items-center gap-2 font-medium hover:underline"><span className="h-3 w-3 rounded-sm" style={{ background: p.color }} aria-hidden />{p.name}</Link>
                {canEdit && <ProjectActions id={p.id} name={p.name} archived={p.archived} />}
              </div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: p.color }} /></div>
              <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{s.open} open · {s.done} done</span><span>{s.pct}%</span></div>
            </Card>
          );
        })}
      </div>
      {!projects.length && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground"><FolderKanban className="h-6 w-6" aria-hidden />No projects yet. Create one, or type a project name when adding a task.</Card>
      )}
    </>
  );
}
