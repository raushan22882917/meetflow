import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { enabledCatalog } from "@/lib/integrations/enabled";
import { pmAdapters } from "@/lib/integrations/registry";
import { IntegrationsView } from "./integrations-view";

export default async function Integrations({ searchParams }: { searchParams: { connected?: string; error?: string } }) {
  const ctx = await requireCtx();
  const [rows, members] = await Promise.all([db.integration.findMany({ where: { workspaceId: ctx.workspace.id } }), workspaceMembers(ctx.workspace.id)]);
  const items = enabledCatalog().map((c) => {
    const r = rows.find((x) => x.provider === c.provider);
    const cfg = { ...((r?.config as Record<string, unknown>) ?? {}) };
    delete cfg.webhookSecret; delete cfg.webhookToken;
    return {
      ...c,
      envConfigured: c.envKeys.every((k) => !!process.env[k]),
      implemented: c.kind !== "PM" || !!pmAdapters[c.provider],
      connected: !!r, isDefault: !!r?.isDefault, config: cfg,
      webhookUrl: r && c.kind === "PM" ? `${process.env.APP_URL}/api/webhooks/${c.provider}/${r.id}?s=${(r.config as any).webhookSecret}` : null,
    };
  });
  return (
    <>
      <PageHeader title="Integrations" sub="Connect where tasks live and where your team talks." />
      {searchParams.connected && <p className="mb-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">Connected {searchParams.connected}.</p>}
      {searchParams.error && <p className="mb-3 rounded-md border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">Connection failed: {searchParams.error}</p>}
      <IntegrationsView items={items} members={members.map((m) => ({ id: m.id, name: m.name }))} isAdmin={ctx.role === "ADMIN"} plan={ctx.workspace.plan} />
    </>
  );
}
