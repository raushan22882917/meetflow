import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { ScrollText as HeaderIcon } from "lucide-react";
import { UpgradeCard } from "@/components/upgrade-card";

export default async function Audit() {
  const ctx = await requireCtx("ADMIN");
  if (ctx.workspace.plan !== "BUSINESS")
    return (<><PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Audit log" /><UpgradeCard icon={HeaderIcon} plan="Team Pro" title="See every change in your workspace" body="The audit log records who invited people, changed roles, connected tools, edited tasks and more, with the time of each change." perks={["Every admin and member action", "Who did it and when", "Last 200 events at a glance", "Data-retention policies on Team Pro"]} /></>);
  const logs = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 200 });
  const users = await db.user.findMany({ where: { id: { in: logs.map((l) => l.actorId).filter(Boolean) as string[] } } });
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Audit log" sub="Every change, who made it and when." />
      <Card className="divide-y divide-border text-sm">
        {logs.map((l) => <div key={l.id} className="flex justify-between p-3"><span><b>{l.action}</b> {l.entity && <span className="text-muted-foreground">{l.entity} {l.entityId?.slice(0, 8)}</span>}</span><span className="text-xs text-muted-foreground">{users.find((u) => u.id === l.actorId)?.email ?? "system"} · {l.createdAt.toLocaleString()}</span></div>)}
      </Card>
    </>
  );
}
