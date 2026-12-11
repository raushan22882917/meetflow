import { requireCtx } from "@/lib/session";
import { db } from "@/lib/db";
import { monthStart } from "@/lib/usage";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { weeklyStats } from "@/lib/followup";
import Link from "next/link";
import { PLANS } from "@/lib/plans";
import { BarChart3 as HeaderIcon, Sparkles } from "lucide-react";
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
  const since = monthStart();
  const [geminiEvents, geminiSessionCount] = await Promise.all([
    db.geminiUsageEvent.findMany({ where: { workspaceId: ctx.workspace.id, createdAt: { gte: since } }, select: { inputTokens: true, outputTokens: true, audioSec: true, toolCalls: true, costUsd: true } }),
    db.geminiSession.count({ where: { workspaceId: ctx.workspace.id, startedAt: { gte: since } } }),
  ]);
  const gTokens = geminiEvents.reduce((a, e) => a + e.inputTokens + e.outputTokens, 0);
  const gAudioMin = (geminiEvents.reduce((a, e) => a + e.audioSec, 0) / 60).toFixed(1);
  const gTools = geminiEvents.reduce((a, e) => a + e.toolCalls, 0);
  const gCost = geminiEvents.reduce((a, e) => a + e.costUsd, 0).toFixed(4);

  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Analytics" sub={level === "team" ? "Last 7 days: promises made vs kept, by person." : "Last 7 days: your promises made vs kept. Team Pro adds everyone on your team."} />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        {[["Promised", s.promised], ["Kept", `${s.kept} (${pct}%)`], ["Overdue now", s.overdue]].map(([l, v]) => <Card key={l}><CardBody><div className="text-3xl font-bold">{v}</div><div className="text-sm text-muted-foreground">{l}</div></CardBody></Card>)}
      </div>
      <Card className="mb-4">
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4 text-primary" /> Gemini AI &amp; Live Voice (This Month)</CardTitle></CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-5">
          {[["Live Sessions", geminiSessionCount], ["Audio Minutes", gAudioMin], ["Total Tokens", gTokens.toLocaleString()], ["Tool Calls", gTools], ["Est. Cost", `$${gCost}`]].map(([l, v]) => (
            <div key={String(l)}>
              <div className="text-2xl font-bold">{v}</div>
              <div className="text-xs text-muted-foreground">{l}</div>
            </div>
          ))}
        </CardBody>
      </Card>
      <Card><CardHeader><CardTitle>By person</CardTitle></CardHeader>
        <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3">Person</th><th>Promised</th><th>Kept</th><th>Overdue</th></tr></thead>
          <tbody className="divide-y divide-border">{s.byPerson.map((p) => <tr key={p.name}><td className="p-3 font-medium">{p.name}</td><td>{p.promised}</td><td>{p.kept}</td><td className={p.overdue ? "font-semibold text-red-400" : ""}>{p.overdue}</td></tr>)}</tbody></table>
      </Card>
    </>
  );
}
