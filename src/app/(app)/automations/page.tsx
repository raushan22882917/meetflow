import { Workflow } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { workspaceMembers } from "@/components/members";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { AutomationManager } from "./automation-manager";
import { Workflow as HeaderIcon } from "lucide-react";

export default async function Automations() {
  const ctx = await requireCtx();
  const [list, members] = await Promise.all([
    db.automation.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, include: { runs: { orderBy: { createdAt: "desc" }, take: 3 } } }),
    workspaceMembers(ctx.workspace.id),
  ]);
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Connect" title="Automations" sub="If this happens in a meeting, do that. No code needed." />
      {!list.length && !hasRole(ctx.role, "ADMIN") && <Card className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground"><Workflow className="h-6 w-6" aria-hidden />No automations yet. An admin can create them.</Card>}
      <AutomationManager isAdmin={hasRole(ctx.role, "ADMIN")} members={members.map((m) => ({ id: m.id, name: m.name }))}
        items={list.map((a) => ({ id: a.id, name: a.name, enabled: a.enabled, trigger: a.trigger, conditions: a.conditions as Record<string, unknown>, actions: a.actions as { type: string }[], runs: a.runs.map((r) => ({ id: r.id, status: r.status, detail: r.detail, at: r.createdAt.toISOString() })) }))} />
    </>
  );
}
