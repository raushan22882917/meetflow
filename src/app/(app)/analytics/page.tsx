import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { weeklyStats } from "@/lib/followup";
import Link from "next/link";

export default async function Analytics() {
  const ctx = await requireCtx();
  if (ctx.workspace.plan !== "BUSINESS")
    return (<><PageHeader title="Analytics" /><Card><CardBody>Analytics is part of the Business plan. <Link className="text-brand hover:underline" href="/billing">Upgrade</Link></CardBody></Card></>);
  const s = await weeklyStats(ctx.workspace.id);
  const pct = s.promised ? Math.round((s.kept / s.promised) * 100) : 0;
  return (
    <>
      <PageHeader title="Analytics" sub="Last 7 days: promises made vs kept." />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        {[["Promised", s.promised], ["Kept", `${s.kept} (${pct}%)`], ["Overdue now", s.overdue]].map(([l, v]) => <Card key={l}><CardBody><div className="text-3xl font-bold">{v}</div><div className="text-sm text-muted-foreground">{l}</div></CardBody></Card>)}
      </div>
      <Card><CardHeader><CardTitle>By person</CardTitle></CardHeader>
        <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3">Person</th><th>Promised</th><th>Kept</th><th>Overdue</th></tr></thead>
          <tbody className="divide-y divide-border">{s.byPerson.map((p) => <tr key={p.name}><td className="p-3 font-medium">{p.name}</td><td>{p.promised}</td><td>{p.kept}</td><td className={p.overdue ? "font-semibold text-red-400" : ""}>{p.overdue}</td></tr>)}</tbody></table>
      </Card>
    </>
  );
}
