"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { IntegrationIcon } from "@/components/integration-icons";

type Item = { stat?: string | null; provider: string; label: string; kind: string; blurb: string; fields?: string[]; envConfigured: boolean; implemented: boolean; connected: boolean; personal?: boolean; isDefault: boolean; config: Record<string, any>; webhookUrl: string | null };
type Opt = { id: string; name: string };

export function IntegrationsView({ items, members, isAdmin, plan, voice }: { items: Item[]; members: Opt[]; isAdmin: boolean; plan: string; voice?: { node: React.ReactNode; connected: boolean } }) {
  const [filter, setFilter] = useState<"all" | "connected" | "PM" | "COMMS" | "CALENDAR">("all");
  const [q, setQ] = useState("");
  const sections: [string, string][] = [["CALENDAR", "Calendar"], ["PM", "Project tools"], ["COMMS", "Chat and reminders"]];
  const showVoice = !!voice && (!needleOf(q) || "discord voice calls record bot".includes(needleOf(q))) && (filter === "all" || filter === "COMMS" || (filter === "connected" && voice.connected));
  const connected = items.filter((i) => i.connected || i.personal).length + (voice?.connected ? 1 : 0);
  const needle = q.trim().toLowerCase();
  const match = (i: Item) => (!needle || i.label.toLowerCase().includes(needle) || i.blurb.toLowerCase().includes(needle)) && (filter === "all" || (filter === "connected" ? i.connected || !!i.personal : i.kind === filter));
  const shown = items.filter(match);
  const chips: ["all" | "connected" | "PM" | "COMMS" | "CALENDAR", string][] = [["all", "All"], ["connected", `Connected (${connected})`], ["CALENDAR", "Calendar"], ["PM", "Project tools"], ["COMMS", "Chat"]];
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter integrations">
          {chips.map(([k, label]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${filter === k ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}>{label}</button>)}
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search integrations" aria-label="Search integrations" className="h-9 w-full max-w-xs rounded-lg border border-border bg-card/50 px-3 text-sm sm:w-64" />
      </div>
      <p className="-mt-3 text-sm text-muted-foreground">Integrations are optional. MeetFlow has its own task board, calendar and reminders, and these connect the tools you already use.</p>
      {sections.map(([kind, title]) => {
        const rows = shown.filter((i) => i.kind === kind);
        const withVoice = kind === "COMMS" && showVoice;
        if (!rows.length && !withVoice) return null;
        return (
          <section key={kind}>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-medium">{title}<span className="text-xs font-normal text-muted-foreground">{rows.length + (withVoice ? 1 : 0)}</span></h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{withVoice && voice!.node}{rows.map((i) => <Row key={i.provider} item={i} members={members} isAdmin={isAdmin} plan={plan} />)}</div>
          </section>
        );
      })}
      {!shown.length && !showVoice && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nothing matches. Try another word or filter.</p>}
    </div>
  );
}

const needleOf = (s: string) => s.trim().toLowerCase();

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

  const available = item.implemented && (item.envConfigured || ["teams", "discord", "gchat", "telegram"].includes(item.provider));
  const needsSetup = (item.provider === "whatsapp" && !item.envConfigured) || !available;
  const enable = async () => { const r = await fetch("/api/integrations/config", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: item.provider }) }); if (!r.ok) setMsg((await r.json()).error); router.refresh(); };
  const needsAttention = item.connected && item.kind === "PM" && !cfg.defaultProject;

  const action = !item.connected && item.personal ? (
    <div className="flex gap-2"><Button size="sm" variant="outline" onClick={async () => { const r = await fetch("/api/calendar/disconnect", { method: "POST" }).catch(() => null); if (r?.ok) location.reload(); }}>Disconnect mine</Button><Button size="sm" variant="ghost" asChild><a href="/calendar">Open calendar</a></Button></div>
  ) : item.connected ? (
    <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setOpen(true)}>Manage</Button>{item.kind === "CALENDAR" && <Button size="sm" variant="ghost" asChild><a href="/calendar">Open calendar</a></Button>}</div>
  ) : needsSetup ? <Button size="sm" variant="outline" disabled>Coming soon</Button>
  : locked ? <Button size="sm" variant="outline" asChild><a href="/billing">Upgrade to Pro</a></Button>
  : !isAdmin ? <span className="text-xs text-muted-foreground">Ask an admin to connect</span>
  : ["teams", "whatsapp", "discord", "gchat", "telegram"].includes(item.provider) ? <Button size="sm" variant="brand" onClick={enable}>Set up</Button>
  : <Button size="sm" variant="brand" asChild><a href={`/api/integrations/${item.provider}/connect`}>Connect</a></Button>;

  return (
    <>
      <Card className="flex flex-col transition-colors hover:border-ring/40">
        <CardBody className="flex h-full flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <IntegrationIcon provider={item.provider} size={40} />
            {item.connected || item.personal ? <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Connected</span>
              : locked ? <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[11px] text-amber-300">Pro</span> : null}
          </div>
          <div className="min-h-[3.25rem]">
            <div className="flex items-center gap-1.5 font-medium">{item.label}{item.isDefault && <Badge tone="brand">default</Badge>}</div>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.blurb}</p>
          </div>
          {!item.connected && item.personal && <p className="text-xs text-emerald-400">Your own calendar is connected. Availability is read with your permission.</p>}
          {item.connected && item.stat && <p className="text-xs text-emerald-400">{item.stat}</p>}
          {needsAttention && <p className="rounded-md bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-300">Choose a default {item.provider === "notion" ? "database" : "project"} so tasks sync. Until then they stay in MeetFlow.</p>}
          {msg && !item.connected && <p className="text-xs text-red-400">{msg}</p>}
          <div className="mt-auto pt-1">{action}</div>
        </CardBody>
      </Card>
      {open && item.connected && (
        <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={`${item.label} settings`}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-3"><IntegrationIcon provider={item.provider} size={32} /><div><div className="font-medium">{item.label}</div><div className="text-xs text-muted-foreground">Settings</div></div></div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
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
              {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
            </div>
            {isAdmin && (
              <div className="flex items-center justify-between border-t border-border px-5 py-3">
                <Button size="sm" variant="ghost" className="text-red-400" onClick={async () => { if (confirm(`Disconnect ${item.label}?`)) { await fetch(`/api/integrations/config?provider=${item.provider}`, { method: "DELETE" }); setOpen(false); router.refresh(); } }}>Disconnect</Button>
                <Button size="sm" onClick={() => patch({ config: cfg, userMapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)) })}>Save changes</Button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}