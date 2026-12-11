import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { enabledCatalog } from "@/lib/integrations/enabled";
import { pmAdapters } from "@/lib/integrations/registry";
import { DiscordVoice } from "./discord-voice";
import { discordConfigured, discordInviteUrl } from "@/lib/discord";
import { IntegrationsView } from "./integrations-view";
import { TeamCalendars } from "./team-calendars";
import { Plug as HeaderIcon } from "lucide-react";
import { AlertTriangle, CheckCircle2, Clock, Plug, RefreshCw } from "lucide-react";
import { StatCard } from "@/components/ui/app-ui";

export default async function Integrations(props: { searchParams: Promise<{ connected?: string; error?: string }> }) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  const ws = ctx.workspace.id;
  const [rows, members, upcoming, links, waiting] = await Promise.all([
    db.integration.findMany({ where: { workspaceId: ws } }),
    workspaceMembers(ws),
    db.meeting.findMany({ where: { workspaceId: ws, status: "SCHEDULED", scheduledAt: { gte: new Date() } }, select: { botEnabled: true } }),
    db.externalTaskLink.groupBy({ by: ["provider"], where: { task: { workspaceId: ws } }, _count: true }),
    db.task.count({ where: { workspaceId: ws, status: { in: ["TODO", "IN_PROGRESS"] }, links: { none: {} } } }),
  ]);
  const connectedCals = new Set((await db.memberCalendar.findMany({ where: { workspaceId: ws }, select: { userId: true } })).map((c) => c.userId));
  const discord = await db.discordLink.findMany({ where: { workspaceId: ws }, select: { guildId: true, guildName: true } });
  const items = enabledCatalog().map((c) => {
    const r = rows.find((x) => x.provider === c.provider);
    const cfg = { ...((r?.config as Record<string, unknown>) ?? {}) };
    delete cfg.webhookSecret; delete cfg.webhookToken;
    return {
      ...c,
      envConfigured: c.envKeys.every((k) => !!process.env[k]),
      implemented: c.kind !== "PM" || !!pmAdapters[c.provider],
      stat: !r ? null : c.kind === "CALENDAR" ? `${upcoming.length} upcoming meetings · bot on for ${upcoming.filter((m) => m.botEnabled).length}` : c.kind === "PM" ? `${links.find((l) => l.provider === c.provider)?._count ?? 0} tasks synced${r.isDefault && waiting ? ` · ${waiting} waiting` : ""}` : null,
      connected: !!r, personal: c.provider === "google-calendar" && !r && connectedCals.has(ctx.user.id), isDefault: !!r?.isDefault, config: cfg,
      webhookUrl: r && c.kind === "PM" ? `${process.env.APP_URL}/api/webhooks/${c.provider}/${r.id}?s=${(r.config as any).webhookSecret}` : null,
    };
  });
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Connect" title="Integrations" sub="Connect where tasks live and where your team talks." />
      {searchParams.connected && <p className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] px-4 py-3 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4 shrink-0" />{searchParams.connected === "my-calendar" ? "Your calendar is connected. The AI can now include your availability." : `Connected ${searchParams.connected}.`}</p>}
      {searchParams.error && <p className="mb-4 flex items-center gap-2 rounded-xl border border-red-400/20 bg-red-400/[0.07] px-4 py-3 text-sm text-red-300"><AlertTriangle className="h-4 w-4 shrink-0" />Connection failed: {searchParams.error}</p>}
      <div className="mb-6 grid grid-cols-3 gap-2.5 sm:gap-3">
        <StatCard label="Connected" value={<>{items.filter((i) => i.connected || i.personal).length}<span className="text-base text-muted-foreground"> / {items.length}</span></>} icon={Plug} hint="Tools linked to this workspace" />
        <StatCard label="Synced" value={links.reduce((a, l) => a + l._count, 0)} icon={RefreshCw} hint="Tasks pushed to your tools" />
        <StatCard label="Waiting" value={waiting} icon={Clock} tone={waiting ? "amber" : "default"} hint={waiting ? "Open tasks not in any tool yet" : "Everything is synced"} />
      </div>
      <TeamCalendars people={members.map((m) => ({ id: m.id, name: m.name, email: m.email ?? null, connected: connectedCals.has(m.id) }))} me={ctx.user.id} googleReady={!!process.env.GOOGLE_CLIENT_ID} />
      <IntegrationsView items={items} members={members.map((m) => ({ id: m.id, name: m.name }))} isAdmin={ctx.role === "ADMIN"} plan={ctx.workspace.plan} voice={{ connected: discord.length > 0, node: <DiscordVoice links={discord} configured={discordConfigured()} inviteUrl={discordInviteUrl()} isAdmin={ctx.role === "ADMIN"} /> }} />
    </>
  );
}
