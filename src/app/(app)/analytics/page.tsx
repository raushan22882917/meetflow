import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { weeklyStats } from "@/lib/followup";
import Link from "next/link";
import { PLANS } from "@/lib/plans";
import { BarChart3 as HeaderIcon } from "lucide-react";
import { UpgradeCard } from "@/components/upgrade-card";

export default async function Analytics() {
  const ctx = await requireCtx();
  const level = PLANS[ctx.workspace.plan].analytics;
  if (level === "none")
    return (<><PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Analytics" /><UpgradeCard icon={HeaderIcon} plan="Pro" title="Know which promises get kept" body="Analytics shows the action items from your meetings over the last 7 days: how many were promised, how many were done, and what is overdue." perks={["Promises made vs kept", "Overdue tasks at a glance", "Your own numbers on Pro", "Everyone on your team with Team Pro"]} /></>);
  const all = await weeklyStats(ctx.workspace.id);
  // Pro sees only their own numbers; Team Pro sees everyone.
  const mine = (n: string) => n === (ctx.user.name ?? ctx.user.email);
  const byPerson = level === "team" ? all.byPerson : all.byPerson.filter((p) => mine(p.name));
  const s = level === "team" ? all : { ...all, byPerson, promised: byPerson.reduce((a, p) => a + p.promised, 0), kept: byPerson.reduce((a, p) => a + p.kept, 0), overdue: byPerson.reduce((a, p) => a + p.overdue, 0) };
  const pct = s.promised ? Math.round((s.kept / s.promised) * 100) : 0;
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Analytics" sub={level === "team" ? "Last 7 days: promises made vs kept, by person." : "Last 7 days: your promises made vs kept. Team Pro adds everyone on your team."} />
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
