import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody } from "@/components/ui/card";

export default async function Audit() {
  const ctx = await requireCtx("ADMIN");
  if (ctx.workspace.plan !== "BUSINESS")
    return (<><PageHeader title="Audit log" /><Card><CardBody>The audit log viewer is part of the Business plan. <Link className="text-brand hover:underline" href="/billing">Upgrade</Link></CardBody></Card></>);
  const logs = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 200 });
  const users = await db.user.findMany({ where: { id: { in: logs.map((l) => l.actorId).filter(Boolean) as string[] } } });
  return (
    <>
      <PageHeader title="Audit log" sub="Every change, who made it and when." />
      <Card className="divide-y divide-border text-sm">
        {logs.map((l) => <div key={l.id} className="flex justify-between p-3"><span><b>{l.action}</b> {l.entity && <span className="text-muted-foreground">{l.entity} {l.entityId?.slice(0, 8)}</span>}</span><span className="text-xs text-muted-foreground">{users.find((u) => u.id === l.actorId)?.email ?? "system"} · {l.createdAt.toLocaleString()}</span></div>)}
      </Card>
    </>
  );
}
