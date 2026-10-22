"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { IntegrationIcon } from "@/components/integration-icons";

type Item = { stat?: string | null; provider: string; label: string; kind: string; blurb: string; fields?: string[]; envConfigured: boolean; implemented: boolean; connected: boolean; isDefault: boolean; config: Record<string, any>; webhookUrl: string | null };
type Opt = { id: string; name: string };

export function IntegrationsView({ items, members, isAdmin, plan }: { items: Item[]; members: Opt[]; isAdmin: boolean; plan: string }) {
  const sections = [["PM", "Project management"], ["COMMS", "Communication"], ["CALENDAR", "Calendars"]];
  return (
    <div className="space-y-8">
      {sections.map(([kind, title]) => {
        const rows = items.filter((i) => i.kind === kind);
        if (!rows.length) return null;
        return (
          <section key={kind}>
            <h2 className="eyebrow mb-3">{title}</h2>
            <div className="grid gap-4 md:grid-cols-2">{rows.map((i) => <Row key={i.provider} item={i} members={members} isAdmin={isAdmin} plan={plan} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

function Row({ item, members, isAdmin, plan }: { item: Item; members: Opt[]; isAdmin: boolean; plan: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<Opt[] | null>(null);
  const [users, setUsers] = useState<{ id: string; name: string; email?: string }[] | null>(null);
  const [cfg, setCfg] = useState<Record<string, any>>(item.config);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const patch = async (body: object) => {
    const r = await fetch("/api/integrations/config", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: item.provider, ...body }) });
    setMsg(r.ok ? "Saved" : (await r.json()).error);
    router.refresh();
  };
  const load = async (what: "projects" | "users") => {
    const r = await fetch(`/api/integrations/${item.provider}/${what}`);
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    what === "projects" ? setProjects(j) : setUsers(j);
  };
  const locked = item.provider === "whatsapp" && plan === "FREE";

  return (
    <Card className="transition-colors hover:border-ring/40">
      <CardBody className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <IntegrationIcon provider={item.provider} />
            <div>
              <div className="flex items-center gap-1.5 font-medium">{item.label} {item.isDefault && <Badge tone="brand">default</Badge>}</div>
              <div className="text-xs text-muted-foreground">{item.blurb}</div>
              {item.connected && item.stat && <div className="mt-1 text-xs font-medium text-emerald-400">{item.stat}{item.kind === "CALENDAR" && <> · <a className="underline underline-offset-4" href="/calendar">open calendar</a></>}</div>}
            </div>
          </div>
          {item.connected ? <Badge tone="green">connected</Badge> : !item.implemented ? <Badge>coming soon</Badge> : null}
        </div>
        {!item.connected && isAdmin && item.implemented && (
          locked ? <p className="text-xs text-amber-300">Requires Pro plan.</p> :
          ["teams", "whatsapp", "discord", "gchat", "telegram"].includes(item.provider) ? (
            item.provider === "whatsapp" && !item.envConfigured ? <p className="text-xs text-muted-foreground">Set Twilio credentials in .env to enable (see README).</p> :
            <Button size="sm" variant="brand" onClick={async () => { const r = await fetch("/api/integrations/config", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: item.provider }) }); if (!r.ok) setMsg((await r.json()).error); router.refresh(); }}>Enable</Button>
          ) :
          item.envConfigured ? <Button size="sm" variant="brand" asChild><a href={`/api/integrations/${item.provider}/connect`}>Connect</a></Button> :
          <p className="text-xs text-muted-foreground">Set {item.label} credentials in .env to enable (see README).</p>
        )}
        {msg && !item.connected && <p className="text-xs text-red-400">{msg}</p>}
        {item.connected && (
          <>
            {item.kind === "PM" && !cfg.defaultProject && <p className="text-xs text-amber-400">Choose a default {item.provider === "notion" ? "database" : "project"} in Settings. Until then, tasks stay only in Notemaker.</p>}
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpen(!open)}>{open ? "Hide settings" : "Settings"}</Button>
              {isAdmin && <Button size="sm" variant="ghost" onClick={async () => { if (confirm(`Disconnect ${item.label}?`)) { await fetch(`/api/integrations/config?provider=${item.provider}`, { method: "DELETE" }); router.refresh(); } }}>Disconnect</Button>}
            </div>
            {open && (
              <div className="space-y-3 border-t border-border pt-3 text-sm">
                {item.kind === "PM" && (
                  <>
                    <div className="flex items-center gap-2"><input type="checkbox" checked={item.isDefault} disabled={!isAdmin} onChange={() => patch({ isDefault: true })} /> <span>Use as default tool</span></div>
                    <div>
                      <Label>Default project / board</Label>
                      <div className="flex gap-2">
                        <Select value={cfg.defaultProject ?? ""} onChange={(e) => setCfg({ ...cfg, defaultProject: e.target.value, ...(item.provider === "trello" ? { boardId: (projects?.find((p) => p.id === e.target.value) as any)?.meta?.boardId } : {}) })}>
                          <option value="">{cfg.defaultProject ? cfg.defaultProject : "— choose —"}</option>
                          {projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </Select>
                        <Button size="sm" variant="outline" onClick={() => load("projects")}>Load</Button>
                      </div>
                    </div>
                    <div><Label>Project per meeting type (JSON, e.g. {`{"standup":"OPS"}`})</Label>
                      <Input defaultValue={JSON.stringify(cfg.projectByMeetingType ?? {})} onChange={(e) => { try { setCfg({ ...cfg, projectByMeetingType: JSON.parse(e.target.value) }); } catch {} }} /></div>
                    {item.fields && (
                      <div className="grid grid-cols-2 gap-2">
                        {item.fields.map((f) => (<div key={f}><Label>Field: {f}</Label><Input defaultValue={cfg.fieldMapping?.[f] ?? ""} placeholder="default" onChange={(e) => setCfg({ ...cfg, fieldMapping: { ...cfg.fieldMapping, [f]: e.target.value } })} /></div>))}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center justify-between"><Label>User mapping</Label><button className="text-xs font-medium text-brand hover:underline" onClick={() => load("users")}>Load {item.label} users</button></div>
                      {members.map((m) => (
                        <div key={m.id} className="mb-1 flex items-center gap-2"><span className="w-32 truncate">{m.name}</span>
                          <Select value={mapping[m.id] ?? ""} onChange={(e) => setMapping({ ...mapping, [m.id]: e.target.value })}><option value="">auto (by email)</option>{users?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></div>
                      ))}
                    </div>
                    {item.webhookUrl && <div><Label>Webhook URL (paste into {item.label})</Label><Input readOnly value={item.webhookUrl} onFocus={(e) => e.target.select()} /></div>}
                  </>
                )}
                {item.provider === "slack" && <div><Label>Summary channel (ID, e.g. C0123456 or #general)</Label><Input defaultValue={cfg.channel ?? ""} onChange={(e) => setCfg({ ...cfg, channel: e.target.value })} /></div>}
                {["teams", "discord", "gchat"].includes(item.provider) && <div><Label>{{ teams: "Teams incoming-webhook / Workflows URL", discord: "Discord webhook URL (Channel settings → Integrations → Webhooks)", gchat: "Google Chat webhook URL (Space → Apps & integrations → Webhooks)" }[item.provider]}</Label><Input defaultValue={cfg.webhookUrl ?? ""} placeholder="https://…" onChange={(e) => setCfg({ ...cfg, webhookUrl: e.target.value })} /></div>}
                {item.provider === "telegram" && (
                  <div className="space-y-2">
                    <div><Label>Bot token (from @BotFather){cfg.chatId ? " — saved; leave blank to keep" : ""}</Label><Input type="password" autoComplete="off" placeholder="123456:ABC…" onChange={(e) => setCfg({ ...cfg, botToken: e.target.value })} /></div>
                    <div><Label>Chat ID (group or channel; add the bot first)</Label><Input defaultValue={cfg.chatId ?? ""} placeholder="-1001234567890" onChange={(e) => setCfg({ ...cfg, chatId: e.target.value })} /></div>
                  </div>
                )}
                {isAdmin && ["discord", "gchat", "telegram"].includes(item.provider) && <Button size="sm" variant="outline" onClick={async () => { const r = await fetch("/api/integrations/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: item.provider }) }); setMsg(r.ok ? "Test message sent ✓" : (await r.json()).error); }}>Send test message</Button>}
                {isAdmin && <Button size="sm" onClick={() => patch({ config: cfg, userMapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)) })}>Save</Button>}
                {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
